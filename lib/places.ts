import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { parse } from 'yaml';
import { locate, type Shape } from './geo';

export interface Photo {
    name: string;
    url: string;
}

export interface Visit {
    /** "2025", "2025-05" or "2025-05-17" */
    date: string;
    /** The story and photos of this visit alone; both may be empty. */
    body: string;
    photos: Photo[];
}

export interface Place {
    slug: string;
    title: string;
    /** Longitude, latitude */
    coordinates: [number, number];
    /** A `country` entry tints the country without highlighting a region. */
    type: 'city' | 'region' | 'country';
    /** Every visit, oldest first. */
    visits: Visit[];
    /** Drafts are only shown while editing. */
    draft: boolean;
    /** The text about the place as a whole. */
    body: string;
    /** Its gallery: the files listed under `photos`, or else every image that no visit uses. */
    photos: Photo[];
    /** Every image in the folder, including those only used inside the text. */
    images: Photo[];
}

/** What the map needs to know about a place. */
export interface PlaceSummary {
    slug: string;
    title: string;
    coordinates: [number, number];
    type: Place['type'];
    hasStory: boolean;
    /** The years it was visited in; empty if the entry has no date. */
    years: number[];
    /** Codes of the highlighted shapes it belongs to. */
    country: string | null;
    region: string | null;
    /** Up to three photo addresses for the hover card. */
    preview: string[];
}

/** The folder with everything that is written for the site. It is kept outside the project and git. */
const CONTENT_DIR = process.env.CONTENT_DIR ?? join(process.cwd(), 'content');

/** One folder per place, with its story and photos. */
export const PLACES_DIR = join(/*turbopackIgnore: true*/ CONTENT_DIR, 'places');
export const PLACE_TYPES = ['city', 'region', 'country'];
const IMAGE = /\.(jpe?g|png|webp|avif|gif)$/i;

export const VISIT_DATE = /^\d{4}(-\d{2}(-\d{2})?)?$/;

/** The photos of the place and of all its visits. The first one is the cover. */
export const allPhotos = (place: Place) => [...place.photos, ...place.visits.flatMap((visit) => visit.photos)];

/** A place can be opened once it or one of its visits has text or photos. */
export const hasStory = (place: Place) =>
    Boolean(place.body) || place.visits.some((visit) => visit.body) || allPhotos(place).length > 0;

/** Reduces a place to what the map needs. */
export async function summarize(place: Place): Promise<PlaceSummary> {
    const { slug, title, coordinates, type } = place;
    const { country, region } = await locate(coordinates);
    return {
        slug,
        title,
        coordinates,
        type,
        hasStory: hasStory(place),
        years: [...new Set(place.visits.flatMap(({ date }) => Number(/^\d{4}/.exec(date)?.[0]) || []))],
        country: country?.properties.code ?? null,
        region: type === 'country' ? null : region?.properties.code ?? null,
        preview: allPhotos(place).slice(0, 3).map((photo) => photo.url),
    };
}

async function readImages(slug: string, folder: string[]): Promise<Photo[]> {
    const files = folder.filter((file) => IMAGE.test(file));
    files.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
    return Promise.all(files.map(async (name) => {
        // The version makes browsers fetch a photo again after it is replaced.
        const { mtimeMs } = await stat(join(/*turbopackIgnore: true*/ PLACES_DIR, slug, name));
        const url = `/api/photos/${encodeURIComponent(slug)}/${encodeURIComponent(name)}?v=${Math.round(mtimeMs)}`;
        return { name, url };
    }));
}

/** Splits an entry into its YAML header and its text. */
export function splitEntry(text: string): { header: string; body: string } {
    const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)([\s\S]*)$/.exec(text);
    if (!match) throw new Error('missing the --- header');
    return { header: match[1], body: match[2].trim() };
}

/** The story of one visit, from a file named after its date, such as 2025-05.md. The header is optional. */
function parseVisit(date: string, text: string, images: Photo[]): Visit {
    const { header, body } = /^---\r?\n/.test(text) ? splitEntry(text) : { header: '', body: text.trim() };
    const { photos } = parse(header) ?? {};
    return { date, body, photos: photos === undefined ? [] : findPhotos(photos, images) };
}

function findPhotos(names: unknown, images: Photo[]): Photo[] {
    if (!Array.isArray(names)) throw new Error('photos must be a list');
    return names.flatMap((name: unknown) => images.find((image) => image.name === name) ?? []);
}

function parsePlace(slug: string, text: string, images: Photo[], stories: Visit[]): Place {
    const { header, body } = splitEntry(text);
    const { title, coordinates, type = 'city', visited, draft, photos } = parse(header) ?? {};
    if (typeof title !== 'string' || !title) throw new Error('missing a title');
    if (!PLACE_TYPES.includes(type)) throw new Error(`type must be one of: ${PLACE_TYPES.join(', ')}`);
    const [lng, lat] = Array.isArray(coordinates) ? coordinates : [];
    if (!(Math.abs(lng) <= 180 && Math.abs(lat) <= 90)) {
        throw new Error('coordinates must be [longitude, latitude]');
    }
    // One date or a list of dates. A story of a visit counts as a visit too.
    const dates = new Set([...[visited ?? []].flat().map(String), ...stories.map((story) => story.date)]);
    const ofVisits = new Set(stories.flatMap((story) => story.photos.map((photo) => photo.name)));
    return {
        slug,
        title,
        coordinates: [lng, lat],
        type,
        visits: [...dates].sort().map((date) =>
            stories.find((story) => story.date === date) ?? { date, body: '', photos: [] }),
        draft: draft === true,
        body,
        photos: photos ? findPhotos(photos, images) : images.filter((image) => !ofVisits.has(image.name)),
        images,
    };
}

/** Reads <slug>/index.md and the stories of the visits next to it, for every place. A broken entry is logged and skipped. */
export async function getPlaces(): Promise<Place[]> {
    const entries = await readdir(/*turbopackIgnore: true*/ PLACES_DIR, { withFileTypes: true })
        .catch((error: NodeJS.ErrnoException) => {
            if (error.code !== 'ENOENT') throw error;
            console.error(`The places folder ${PLACES_DIR} does not exist`);
            return [];
        });
    const places = await Promise.all(entries.filter((e) => e.isDirectory() && !e.name.startsWith('.')).map(async ({ name }) => {
        try {
            const read = (file: string) => readFile(join(/*turbopackIgnore: true*/ PLACES_DIR, name, file), 'utf8');
            const folder = await readdir(join(/*turbopackIgnore: true*/ PLACES_DIR, name));
            const images = await readImages(name, folder);
            const dates = folder.filter((file) => file.endsWith('.md')).map((file) => file.slice(0, -3))
                .filter((date) => VISIT_DATE.test(date));
            const stories = await Promise.all(dates.map(async (date) =>
                parseVisit(date, await read(`${date}.md`), images)));
            return parsePlace(name, await read('index.md'), images, stories);
        } catch (error) {
            console.error(`Skipping place "${name}":`, error instanceof Error ? error.message : error);
            return null;
        }
    }));
    return places.filter((place) => place !== null);
}

export async function getPlace(slug: string): Promise<Place | null> {
    return (await getPlaces()).find((place) => place.slug === slug) ?? null;
}

/** Reads an image of a place. Only files listed in its folder can be read. */
export async function readPhoto(slug: string, name: string, drafts: boolean) {
    const place = await getPlace(slug);
    if (place?.draft && !drafts) return null;
    if (!place?.images.some((image) => image.name === name)) return null;
    return readFile(join(/*turbopackIgnore: true*/ PLACES_DIR, slug, name));
}

/** The countries and regions to highlight, worked out from where the places are. */
export async function getVisitedShapes(drafts: boolean): Promise<{ countries: Shape[]; regions: Shape[] }> {
    const countries = new Map<string, Shape>();
    const regions = new Map<string, Shape>();
    for (const place of await getPlaces()) {
        if (place.draft && !drafts) continue;
        const { country, region } = await locate(place.coordinates);
        if (!country) {
            console.error(`Place "${place.slug}" is not in any country`);
            continue;
        }
        // Clicking a shape opens the entry written about that region or country itself.
        const add = (shapes: Map<string, Shape>, shape: Shape, type: Place['type'], countryName?: string) => {
            const { code } = shape.properties;
            const slug = place.type === type && hasStory(place)
                ? place.slug
                : shapes.get(code)?.properties.slug;
            shapes.set(code, { ...shape, properties: { ...shape.properties, country: countryName, slug } });
        };
        add(countries, country, 'country');
        if (region && place.type !== 'country') add(regions, region, 'region', country.properties.name);
    }
    return { countries: [...countries.values()], regions: [...regions.values()] };
}

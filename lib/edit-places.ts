import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { parse, stringify } from 'yaml';
import { InputError } from './editing';
import { getPlace, PLACE_TYPES, PLACES_DIR, splitEntry, VISIT_DATE, type Place } from './places';

export interface VisitInput {
    date: string;
    body: string;
    /** Photo file names in gallery order. */
    photos: string[];
}

export interface PlaceInput {
    title: string;
    type: Place['type'];
    coordinates: [number, number];
    visits: VisitInput[];
    draft: boolean;
    body: string;
    /** Photo file names in gallery order. */
    photos: string[];
    /** Photo files to delete. */
    removedPhotos: string[];
}

const RESERVED = ['new', 'manage'];
const MAX_PHOTO_SIZE = 2400;

const pathOf = (...parts: string[]) => join(/*turbopackIgnore: true*/ PLACES_DIR, ...parts);

const slugify = (text: string) => text
    .replace(/ł/gi, 'l')
    .normalize('NFD')
    // Strip accents from Latin letters only; "й" must not turn into "и".
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '');

function unique(base: string, taken: string[]): string {
    let name = base;
    for (let i = 2; taken.includes(name); i++) name = `${base}-${i}`;
    return name;
}

function check(input: PlaceInput): PlaceInput {
    const strings = (value: unknown) => Array.isArray(value) && value.every((item) => typeof item === 'string');
    const title = typeof input?.title === 'string' ? input.title.trim() : '';
    if (!title) throw new InputError('Give the place a name');
    if (!PLACE_TYPES.includes(input.type)) throw new InputError('Unknown type of place');
    const [lng, lat]: number[] = Array.isArray(input.coordinates) ? input.coordinates : [];
    if (!(Number.isFinite(lng) && Number.isFinite(lat) && Math.abs(lng) <= 180 && Math.abs(lat) <= 90)) {
        throw new InputError('Click the map to choose where the place is');
    }
    if (!Array.isArray(input.visits) || !input.visits.every((visit) =>
        typeof visit?.body === 'string' && strings(visit.photos))) {
        throw new InputError('The entry is incomplete');
    }
    const dates = input.visits.map((visit) => visit.date);
    if (!dates.every((date) => typeof date === 'string' && VISIT_DATE.test(date))) {
        throw new InputError('Write the date as 2025, 2025-05 or 2025-05-17');
    }
    if (typeof input.body !== 'string' || !strings(input.photos) || !strings(input.removedPhotos)) {
        throw new InputError('The entry is incomplete');
    }
    const twice = dates.find((date, index) => dates.indexOf(date) !== index);
    if (twice) throw new InputError(`There are two visits dated ${twice}. Add the day to tell them apart.`);
    const visits = input.visits.toSorted((a, b) => (a.date < b.date ? -1 : 1));
    return { ...input, title, coordinates: [lng, lat], visits };
}

/** Writes a Markdown file, keeping any extra header fields that were added by hand. */
async function writeEntry(file: string, fields: object, body: string) {
    const existing = await readFile(file, 'utf8').then((text) => parse(splitEntry(text).header) ?? {}).catch(() => ({}));
    const yaml = stringify({ ...existing, ...fields }, { collectionStyle: 'any' });
    // Write next to the file first, so a crash can't leave half an entry.
    await writeFile(`${file}.tmp`, `---\n${yaml}---\n${body.trim()}\n`);
    await rename(`${file}.tmp`, file);
}

async function write(slug: string, input: PlaceInput) {
    // Each visit with a story of its own gets a file named after its date.
    for (const { date, body, photos } of input.visits) {
        if (body.trim() || photos.length) await writeEntry(pathOf(slug, `${date}.md`), { photos }, body);
    }
    const dates = input.visits.map((visit) => visit.date);
    await writeEntry(pathOf(slug, 'index.md'), {
        title: input.title,
        type: input.type,
        coordinates: input.coordinates.map((value) => Number(value.toFixed(5))),
        visited: dates.length > 1 ? dates : dates[0],
        draft: input.draft || undefined,
        photos: input.photos,
    }, input.body);
}

async function existingPlace(slug: string): Promise<Place> {
    const place = await getPlace(slug);
    if (!place) throw new InputError('This place no longer exists');
    return place;
}

export async function createPlace(data: PlaceInput): Promise<{ slug: string }> {
    const input = check(data);
    await mkdir(PLACES_DIR, { recursive: true });
    const slug = unique(slugify(input.title) || 'place', [...RESERVED, ...await readdir(PLACES_DIR)]);
    await mkdir(pathOf(slug));
    await write(slug, { ...input, photos: [], visits: input.visits.map((visit) => ({ ...visit, photos: [] })) });
    return { slug };
}

export async function updatePlace(slug: string, data: PlaceInput): Promise<{ slug: string }> {
    const input = check(data);
    const place = await existingPlace(slug);
    const known = new Set(place.images.map((image) => image.name));
    const removed = input.removedPhotos.filter((name) => known.has(name));
    const keep = (names: string[]) => names.filter((name) => known.has(name) && !removed.includes(name));
    const visits = input.visits.map((visit) => ({ ...visit, photos: keep(visit.photos) }));
    await write(place.slug, { ...input, photos: keep(input.photos), visits });

    // Last, so nothing is lost if writing fails: stories that were cleared or moved to another date.
    const stories = new Set(visits.filter((visit) => visit.body.trim() || visit.photos.length).map(({ date }) => date));
    const stale = place.visits.filter(({ date }) => VISIT_DATE.test(date) && !stories.has(date));
    await Promise.all([
        ...stale.map(({ date }) => rm(pathOf(place.slug, `${date}.md`), { force: true })),
        ...removed.map((name) => rm(pathOf(place.slug, name))),
    ]);
    return { slug: place.slug };
}

/** Stores an uploaded photo as WebP. Re-encoding drops its metadata, including the GPS position. */
export async function addPhoto(slug: string, fileName: string, data: ArrayBuffer): Promise<{ name: string }> {
    const place = await existingPlace(slug);
    const photo = await sharp(Buffer.from(data))
        .rotate()
        .resize(MAX_PHOTO_SIZE, MAX_PHOTO_SIZE, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer()
        .catch(() => {
            throw new InputError(`"${fileName}" could not be read. Use a JPEG, PNG or WebP photo.`);
        });
    const base = slugify(fileName.replace(/\.[^.]+$/, '')) || 'photo';
    const name = `${unique(base, place.images.map((image) => image.name.replace(/\.[^.]+$/, '')))}.webp`;
    await writeFile(pathOf(place.slug, name), photo);
    return { name };
}

/** Moves places to the .trash folder in PLACES_DIR, so a wrong click can be undone by hand. */
export async function deletePlaces(slugs: string[]): Promise<void> {
    if (!Array.isArray(slugs) || !slugs.length) throw new InputError('Nothing to delete');
    const places = await Promise.all(slugs.map((slug) => existingPlace(String(slug))));
    await mkdir(pathOf('.trash'), { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    for (const place of places) await rename(pathOf(place.slug), pathOf('.trash', `${stamp}-${place.slug}`));
}

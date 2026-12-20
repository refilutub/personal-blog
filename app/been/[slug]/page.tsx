import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Gallery from '@/components/Place/Gallery';
import PlacePanel from '@/components/Place/PlacePanel';
import Story from '@/components/Place/Story';
import { canEdit } from '@/lib/editing';
import { locate } from '@/lib/geo';
import { allPhotos, getPlace, hasStory } from '@/lib/places';

interface Props {
    params: Promise<{ slug: string }>;
}

async function findPlace(params: Props['params']) {
    const place = await getPlace(decodeURIComponent((await params).slug));
    return place && (!place.draft || await canEdit()) ? place : null;
}

function formatVisited(visited: string): string {
    const match = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(visited);
    if (!match) return visited;
    const [, year, month, day] = match;
    return new Date(Date.UTC(+year, +month - 1, +(day ?? 1))).toLocaleDateString('en-GB', {
        year: 'numeric', month: 'long', day: day ? 'numeric' : undefined, timeZone: 'UTC',
    });
}

/** The start of the story as plain text. */
function summary(markdown: string): string {
    const text = markdown
        .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
        .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/^#{1,6} .*$/gm, '')
        .replace(/^\s*(?:>|[-*+]|\d+\.)\s+/gm, '')
        .replace(/[*_`~]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    return text.length > 160 ? `${text.slice(0, 157).replace(/\s+\S*$/, '')}…` : text;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const place = await findPlace(params);
    if (!place) return {};

    const title = `${place.title} | maaks`;
    const description = summary(place.body || place.visits.find((visit) => visit.body)?.body || '') || `My visit to ${place.title}`;
    const images = allPhotos(place).length
        ? [{ url: `/api/preview/${encodeURIComponent(place.slug)}`, width: 1200, height: 630 }]
        : [];
    return {
        title,
        description,
        // Chat apps and social networks draw their link previews from these.
        openGraph: { title, description, images, type: 'article', siteName: 'maaks.me' },
        twitter: { card: images.length ? 'summary_large_image' : 'summary' },
    };
}

export default async function PlacePage({ params }: Props) {
    const place = await findPlace(params);
    if (!place || !hasStory(place)) notFound();

    const { country, region } = await locate(place.coordinates);
    const details = [
        place.type === 'city' && region?.properties.name,
        place.type !== 'country' && country?.properties.name,
        place.visits.map((visit) => formatVisited(visit.date)).join(', '),
        place.draft && 'Draft',
    ].filter((detail) => detail && detail !== place.title);

    const stories = place.visits.filter((visit) => visit.body || visit.photos.length);

    return (
        <PlacePanel title={place.title} subtitle={details.join(' · ')}
            action={await canEdit() && (
                <Link href={`/been/${encodeURIComponent(place.slug)}/edit`}
                    className="rounded-full bg-white/10 px-3 py-1.5 text-sm hover:bg-white/20">Edit</Link>
            )}>
            <Gallery title={place.title} photos={place.photos} />
            <Story body={place.body} images={place.images} />
            {stories.map(({ date, body, photos }) => (
                <section key={date} className="mt-7 border-t border-white/10 pt-5 first:mt-0 first:border-0 first:pt-0">
                    <h2 className="mb-3 text-lg font-bold text-[#ffcb05]">{formatVisited(date)}</h2>
                    <Gallery title={`${place.title}, ${formatVisited(date)}`} photos={photos} />
                    <Story body={body} images={place.images} />
                </section>
            ))}
        </PlacePanel>
    );
}

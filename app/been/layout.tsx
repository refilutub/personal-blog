import type { Metadata } from 'next';
import Link from 'next/link';
import Globe from '@/components/Globe/Globe';
import { PickProvider } from '@/components/Globe/PickContext';
import { canEdit } from '@/lib/editing';
import { getPlaces, summarize } from '@/lib/places';

export const metadata: Metadata = {
    title: 'been | maaks',
    description: 'Places I have been to',
};

// Places can change while the site is running.
export const dynamic = 'force-dynamic';

/** The globe lives in the layout, so it stays in place while stories open and close. */
export default async function BeenLayout({ children }: { children: React.ReactNode }) {
    const editable = await canEdit();
    const visible = (await getPlaces()).filter((place) => editable || !place.draft);
    const places = await Promise.all(visible.map(summarize));

    return (
        <div className="fixed inset-0 z-0 h-dvh w-screen">
            {/* The map is a canvas, so give keyboards and screen readers real links. */}
            <nav aria-label="Places" className="sr-only">
                <ul>
                    {places.filter((place) => place.hasStory).map((place) => (
                        <li key={place.slug}><Link href={`/been/${encodeURIComponent(place.slug)}`}>{place.title}</Link></li>
                    ))}
                </ul>
            </nav>
            <PickProvider>
                <Globe places={places} editable={editable} />
                {children}
            </PickProvider>
        </div>
    );
}

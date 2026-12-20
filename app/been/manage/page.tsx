import Link from 'next/link';
import { notFound } from 'next/navigation';
import ManageList, { type ManagedCountry } from '@/components/Editor/ManageList';
import PlacePanel from '@/components/Place/PlacePanel';
import { canEdit } from '@/lib/editing';
import { locate } from '@/lib/geo';
import { getPlaces } from '@/lib/places';

/** Lists every place by country and region. `?area=` narrows it to one country or region. */
export default async function ManagePage({ searchParams }: { searchParams: Promise<{ area?: string }> }) {
    if (!await canEdit()) notFound();
    const { area } = await searchParams;

    const countries = new Map<string, ManagedCountry>();
    const places = (await getPlaces()).sort((a, b) => a.title.localeCompare(b.title));
    for (const { slug, title, type, draft, coordinates, visits } of places) {
        const found = await locate(coordinates);
        const regionShape = type === 'country' ? null : found.region;
        if (area && area !== found.country?.properties.code && area !== regionShape?.properties.code) continue;

        const name = found.country?.properties.name ?? 'Not in any country';
        const country = countries.get(name) ?? { name, regions: [] };
        countries.set(name, country);
        const regionName = regionShape?.properties.name ?? null;
        let region = country.regions.find((item) => item.name === regionName);
        if (!region) country.regions.push(region = { name: regionName, places: [] });
        region.places.push({ slug, title, draft, visited: visits.map((visit) => visit.date) });
    }

    return (
        <PlacePanel title="Manage places">
            {area && (
                <Link href="/been/manage" className="mb-4 block text-sm text-[#ffcb05]">Show all places</Link>
            )}
            <ManageList countries={[...countries.values()].sort((a, b) => a.name.localeCompare(b.name))} />
        </PlacePanel>
    );
}

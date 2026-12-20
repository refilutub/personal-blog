'use client';

import { Pencil, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { deletePlaces } from './api';

export interface ManagedCountry {
    name: string;
    regions: { name: string | null; places: { slug: string; title: string; draft: boolean; visited: string[] }[] }[];
}

const iconButton = 'rounded-lg p-1.5 text-white/60 hover:bg-white/10 hover:text-white disabled:opacity-40';

export default function ManageList({ countries }: { countries: ManagedCountry[] }) {
    const router = useRouter();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const remove = async (name: string, places: { slug: string; title: string }[]) => {
        const list = places.map((place) => `• ${place.title}`).join('\n');
        if (!window.confirm(`Delete ${name}? This removes:\n${list}`)) return;
        setBusy(true);
        setError(null);
        try {
            await deletePlaces(places.map((place) => place.slug));
            router.refresh();
        } catch (problem) {
            setError(problem instanceof Error ? problem.message : 'Could not delete');
        } finally {
            setBusy(false);
        }
    };
    const deleteButton = (name: string, places: { slug: string; title: string }[]) => (
        <button type="button" aria-label={`Delete ${name}`} disabled={busy} className={iconButton}
            onClick={() => remove(name, places)}>
            <Trash2 size={15} />
        </button>
    );

    return (
        <>
            {error && <p role="alert" className="mb-3 text-sm text-red-300">{error}</p>}
            {!countries.length && <p className="text-white/60">No places here.</p>}
            {countries.map((country) => (
                <section key={country.name} className="mb-5">
                    <div className="flex items-center justify-between border-b border-white/10 pb-1">
                        <h2 className="font-bold">{country.name}</h2>
                        {deleteButton(country.name, country.regions.flatMap((region) => region.places))}
                    </div>
                    {country.regions.map((region) => (
                        <div key={region.name ?? ''} className="mt-2">
                            {region.name && (
                                <div className="flex items-center justify-between text-sm text-[#ffcb05]">
                                    <h3>{region.name}</h3>
                                    {deleteButton(`${region.name} region`, region.places)}
                                </div>
                            )}
                            <ul>
                                {region.places.map((place) => (
                                    <li key={place.slug} className="flex items-center justify-between pl-3 text-sm">
                                        <span>
                                            {place.title}
                                            <span className="ml-2 text-white/40">{place.visited.join(', ') || 'no date'}</span>
                                            {place.draft && <span className="ml-2 text-white/40">draft</span>}
                                        </span>
                                        <span className="flex">
                                            <Link href={`/been/${encodeURIComponent(place.slug)}/edit`}
                                                aria-label={`Edit ${place.title}`} className={iconButton}>
                                                <Pencil size={15} />
                                            </Link>
                                            {deleteButton(place.title, [place])}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ))}
                </section>
            ))}
        </>
    );
}

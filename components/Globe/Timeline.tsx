'use client';

import { Pause, Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { PlaceSummary } from '@/lib/places';

/** Which places to show: one year, or everything up to a year while the timeline plays. */
export interface Period {
    year: number;
    cumulative: boolean;
}

const STEP_MS = 1500;

export const inPeriod = (place: PlaceSummary, period: Period | null) => {
    if (!period) return true;
    return place.years.some((year) => (period.cumulative ? year <= period.year : year === period.year));
};

const count = (amount: number, one: string, many: string) => `${amount} ${amount === 1 ? one : many}`;

interface Props {
    places: PlaceSummary[];
    /** The places that match the period. */
    shown: PlaceSummary[];
    period: Period | null;
    onChange: (period: Period | null) => void;
}

export default function Timeline({ places, shown, period, onChange }: Props) {
    const [playing, setPlaying] = useState(false);
    const years = [...new Set(places.flatMap((place) => place.years))].sort((a, b) => a - b);

    const index = period ? years.indexOf(period.year) : -1;
    const next = years[index + 1];
    useEffect(() => {
        if (!playing) return;
        const timer = setTimeout(() => {
            // After the last year, show everything again, including places without a date.
            if (next === undefined) setPlaying(false);
            onChange(next === undefined ? null : { year: next, cumulative: true });
        }, STEP_MS);
        return () => clearTimeout(timer);
    }, [playing, next, onChange]);

    const play = () => {
        setPlaying(!playing);
        if (!playing) onChange({ year: years[0], cumulative: true });
    };
    const choose = (choice: Period | null) => {
        setPlaying(false);
        onChange(choice);
    };

    const countries = new Set(shown.flatMap((place) => place.country ?? [])).size;
    const regions = new Set(shown.flatMap((place) => place.region ?? [])).size;
    const cities = shown.filter((place) => place.type === 'city').length;

    return (
        <div className="absolute right-4 bottom-28 left-4 z-10 rounded-2xl border border-white/10 bg-[#1d2635]/70
            px-4 py-2 text-white backdrop-blur-md sm:right-auto sm:bottom-14 sm:left-1/2 sm:max-w-[500px]
            sm:-translate-x-1/2">
            <p aria-live="polite" className="text-center text-sm whitespace-nowrap">
                {count(countries, 'country', 'countries')} · {count(regions, 'region', 'regions')}
                {cities > 0 && ` · ${count(cities, 'city', 'cities')}`}
            </p>
            {years.length > 0 && (
                <div className="mt-1.5 flex items-center gap-3">
                    {years.length > 1 && (
                        <button type="button" aria-label={playing ? 'Pause' : 'Play the timeline'} onClick={play}
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#ffcb05]
                                text-black">
                            {playing ? <Pause size={13} fill="currentColor" /> : <Play size={13} fill="currentColor" />}
                        </button>
                    )}
                    <button type="button" aria-pressed={!period} onClick={() => choose(null)}
                        className={`shrink-0 text-xs ${period ? 'text-white/50 hover:text-white' : 'text-[#ffcb05]'}`}>
                        All
                    </button>
                    <ol className="flex flex-1 overflow-x-auto [scrollbar-width:none]">
                        {years.map((year) => {
                            const active = period?.year === year;
                            const filled = active || (period?.cumulative && year < period.year);
                            return (
                                <li key={year} className="flex-1">
                                    <button type="button" aria-pressed={active}
                                        onClick={() => choose(active && !playing
                                            ? null : { year, cumulative: false })}
                                        className="group flex w-full min-w-12 flex-col items-center gap-1 text-xs">
                                        <span className="flex h-3 w-full items-center">
                                            <span className="h-px flex-1 bg-white/25" />
                                            <span className={`h-2.5 w-2.5 rounded-full border transition-colors ${filled
                                                ? 'border-[#ffcb05] bg-[#ffcb05]'
                                                : 'border-white/50 group-hover:bg-white/50'}`} />
                                            <span className="h-px flex-1 bg-white/25" />
                                        </span>
                                        <span className={active ? 'text-[#ffcb05]' : 'text-white/70'}>{year}</span>
                                    </button>
                                </li>
                            );
                        })}
                    </ol>
                </div>
            )}
        </div>
    );
}

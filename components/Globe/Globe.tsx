'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import { List, MapPinPlus } from 'lucide-react';
import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import Image from 'next/image';
import Link from 'next/link';
import { useParams, usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { PlaceSummary } from '@/lib/places';
import {
    COUNTRY_LAYER, globeStyle, PLACE_LABEL_LAYER, PLACE_LAYER, REGION_LAYER, REGION_OUTLINE_LAYER,
} from './globe-style';
import { usePick } from './PickContext';
import Timeline, { inPeriod, type Period } from './Timeline';

const homeView = () => ({
    center: [17, 48] as [number, number],
    zoom: window.innerWidth < 640 ? 1.4 : 2.3,
    bearing: 0,
    pitch: 0,
});

const PLACE_ZOOM = { city: 6, region: 5.5, country: 4 };
const NO_PADDING = { top: 0, right: 0, bottom: 0, left: 0 };

/** Keeps a selected place clear of PlacePanel. */
const panelPadding = () => window.innerWidth < 768
    ? { ...NO_PADDING, bottom: window.innerHeight * 0.55 }
    : { ...NO_PADDING, left: 440 };

// The globe turns by itself after this long without input, unless zoomed in further than this.
const IDLE_MS = 8000;
const SPIN_MAX_ZOOM = 3.5;
const SPIN_DEGREES_PER_SECOND = 3;
const INPUT_EVENTS = ['pointermove', 'pointerdown', 'wheel', 'keydown', 'touchstart'];

// Extra pixels around the pointer, so pins are easy to tap.
const PIN_REACH = 8;

interface Hovered {
    source: 'countries' | 'regions' | 'places';
    id: string;
}

interface Tooltip {
    x: number;
    y: number;
    name: string;
    country?: string;
    /** The place behind it, if it has an entry of its own. */
    slug?: string;
    /** On touch screens the card stays open and is tapped to open the story. */
    pinned?: boolean;
}

/**
 * How hover photos are laid out, like a hand of cards, for one, two or three photos. The first
 * photo of a place is its cover, so with three it stands in the middle. `x` and `y` move a card
 * from the centre, in pixels. `width` is the space the whole hand takes up.
 */
const HANDS = [
    { width: 160, cards: [{ x: 0, y: 0, tilt: 0, front: true }] },
    { width: 270, cards: [{ x: -54, y: 0, tilt: -7, front: false }, { x: 54, y: 0, tilt: 7, front: false }] },
    {
        width: 330,
        cards: [
            { x: 0, y: 0, tilt: 0, front: true },
            { x: -84, y: 10, tilt: -10, front: false },
            { x: 84, y: 10, tilt: 10, front: false },
        ],
    },
];
// Below this distance from the top, the photos open under the pointer instead of above it.
const HAND_SPACE = 280;

const buttonClass = `flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-[#1d2635]/70
    text-white backdrop-blur-md transition-colors hover:bg-[#2d3a50]/90`;

function HoverCard({ tooltip, photos, width }: { tooltip: Tooltip; photos: string[]; width: number }) {
    const hand = photos.length ? HANDS[photos.length - 1] : null;
    // Keep the photos inside the map.
    const margin = hand ? hand.width / 2 + 8 : 0;
    const left = hand ? Math.max(margin, Math.min(width - margin, tooltip.x)) : tooltip.x;
    const below = hand !== null && tooltip.y < HAND_SPACE;

    const content = (
        <>
            {hand && (
                <div className="relative h-[212px]">
                    {photos.map((url, index) => {
                        const { x, y, tilt, front } = hand.cards[index];
                        return (
                            <div key={url}
                                className={`absolute top-2 left-1/2 overflow-hidden rounded-2xl border-[3px] border-white
                                    bg-[#1d2635] shadow-xl shadow-black/50 ${
                                    front ? 'z-10 h-[190px] w-[146px]' : 'h-[172px] w-[132px]'}`}
                                style={{ transform: `translate(calc(-50% + ${x}px), ${y}px) rotate(${tilt}deg)` }}>
                                <Image src={url} alt="" fill sizes="300px" className="object-cover" />
                            </div>
                        );
                    })}
                </div>
            )}
            <div className="mx-auto w-fit max-w-full rounded-xl border border-white/15 bg-[#1d2635]/85 px-3 py-1.5
                shadow-lg backdrop-blur-md">
                <div className="font-medium">{tooltip.name}</div>
                {tooltip.country && <div className="text-xs text-white/60">{tooltip.country}</div>}
            </div>
        </>
    );
    const className = `absolute z-10 block -translate-x-1/2 text-center text-sm text-white
        ${below ? '' : '-translate-y-full'} ${hand ? '' : 'whitespace-nowrap'}
        ${tooltip.pinned ? '' : 'pointer-events-none'}`;
    const style = { left, top: tooltip.y + (below ? 18 : -14), width: hand?.width };

    return tooltip.pinned && tooltip.slug
        ? <Link href={`/been/${encodeURIComponent(tooltip.slug)}`} className={className} style={style}>{content}</Link>
        : <div className={className} style={style}>{content}</div>;
}

export default function Globe({ places, editable }: { places: PlaceSummary[]; editable: boolean }) {
    const router = useRouter();
    const { slug } = useParams<{ slug?: string }>();
    const selectedSlug = slug && decodeURIComponent(slug);
    const pathname = usePathname();
    const picking = editable && (pathname === '/been/new' || pathname.endsWith('/edit'));
    const { picked, setPicked } = usePick();
    const containerRef = useRef<HTMLDivElement>(null);
    // Set once the map has loaded its style.
    const [map, setMap] = useState<MapLibreMap | null>(null);
    const [tooltip, setTooltip] = useState<Tooltip | null>(null);
    const [period, setPeriod] = useState<Period | null>(null);
    const shown = useMemo(() => places.filter((place) => inPeriod(place, period)), [places, period]);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let cancelled = false;
        let instance: MapLibreMap | null = null;

        const start = async () => {
            const maplibre = await import('maplibre-gl');
            if (cancelled || !containerRef.current) return;

            maplibre.setWorkerUrl(`/maplibre/maplibre-gl-worker.mjs?v=${maplibre.getVersion()}`);
            const map = new maplibre.Map({
                container: containerRef.current,
                style: globeStyle,
                ...homeView(),
                minZoom: 0.8,
                maxZoom: 16,
                attributionControl: { compact: true },
            });
            instance = map;
            map.once('style.load', () => {
                if (!cancelled) setMap(map);
            });
        };

        start().catch((error) => {
            console.error('Could not start the map', error);
            if (!cancelled) setFailed(true);
        });

        return () => {
            cancelled = true;
            setMap(null);
            instance?.remove();
        };
    }, []);

    useEffect(() => {
        if (!map || !picking) return;
        map.getCanvas().style.cursor = 'crosshair';
        const subscription = map.on('click', ({ lngLat }) => {
            const { lng, lat } = lngLat.wrap();
            setPicked([lng, lat]);
        });
        return () => {
            subscription.unsubscribe();
            map.getCanvas().style.cursor = '';
        };
    }, [map, picking, setPicked]);

    useEffect(() => {
        map?.getSource<GeoJSONSource>('picked')?.setData({
            type: 'FeatureCollection',
            features: picked
                ? [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: picked } }]
                : [],
        });
    }, [map, picked]);

    useEffect(() => {
        if (!map || picking) return;

        const featureAt = ({ x, y }: { x: number; y: number }) => {
            const [pin] = map.queryRenderedFeatures(
                [[x - PIN_REACH, y - PIN_REACH], [x + PIN_REACH, y + PIN_REACH]],
                { layers: [PLACE_LAYER, PLACE_LABEL_LAYER] },
            );
            // Topmost layer comes first, so a region wins over its country.
            return pin ?? map.queryRenderedFeatures([x, y], { layers: [REGION_LAYER, COUNTRY_LAYER] })[0];
        };
        type Feature = ReturnType<typeof featureAt>;
        /** The story a click opens. A region without its own opens the nearest one written about a place in it. */
        const storyOf = (feature: Feature, point: { x: number; y: number }): string | undefined => {
            if (!feature) return undefined;
            const { slug, code, hasStory } = feature.properties;
            if (feature.source === 'places') return hasStory ? slug : undefined;
            if (slug || feature.source !== 'regions') return slug;
            const distance = ({ coordinates }: PlaceSummary) => {
                const { x, y } = map.project(coordinates);
                return Math.hypot(x - point.x, y - point.y);
            };
            return shown.filter((place) => place.hasStory && place.region === code)
                .sort((a, b) => distance(a) - distance(b))[0]?.slug;
        };

        let hovered: Hovered | null = null;
        const setHovered = (next: Hovered | null) => {
            if (hovered?.id === next?.id) return;
            if (hovered) map.setFeatureState(hovered, { hover: false });
            if (next) map.setFeatureState(next, { hover: true });
            hovered = next;
        };
        const clear = () => {
            setHovered(null);
            setTooltip(null);
            map.getCanvas().style.cursor = '';
        };

        const subscriptions = [
            map.on('mousemove', (event) => {
                const feature = featureAt(event.point);
                if (!feature) return clear();

                const { slug, code, title, name, country } = feature.properties;
                const story = storyOf(feature, event.point);
                const source = feature.source as Hovered['source'];
                setHovered({ source, id: source === 'places' ? slug : code });
                setTooltip({ x: event.point.x, y: event.point.y, name: title ?? name, country, slug: slug ?? story });
                map.getCanvas().style.cursor = editable || story ? 'pointer' : '';
            }),
            map.on('mouseout', clear),
            map.on('movestart', clear),
            map.on('click', (event) => {
                const feature = featureAt(event.point);
                const story = storyOf(feature, event.point);
                if (story) {
                    const hasPhotos = places.some((place) => place.slug === story && place.preview.length);
                    // Ask the click itself: some browsers say they can't hover although a mouse is used.
                    const touched = (event.originalEvent as PointerEvent).pointerType === 'touch';
                    if (hasPhotos && touched) {
                        const { title, name, country } = feature.properties;
                        const { x, y } = event.point;
                        setTooltip({ x, y, name: title ?? name, country, slug: story, pinned: true });
                    } else {
                        router.push(`/been/${encodeURIComponent(story)}`);
                    }
                } else if (editable && feature) {
                    router.push(feature.source === 'places'
                        ? `/been/${encodeURIComponent(feature.properties.slug)}/edit`
                        : `/been/manage?area=${encodeURIComponent(feature.properties.code)}`);
                }
            }),
        ];
        return () => {
            subscriptions.forEach((subscription) => subscription.unsubscribe());
            clear();
        };
    }, [map, router, picking, editable, places, shown]);

    useEffect(() => {
        map?.getSource<GeoJSONSource>('countries')?.setData('/api/map/countries');
        map?.getSource<GeoJSONSource>('regions')?.setData('/api/map/regions');
        // Regions and countries are already visible as highlights, so only cities get a pin.
        map?.getSource<GeoJSONSource>('places')?.setData({
            type: 'FeatureCollection',
            features: places.filter((place) => place.type === 'city').map(({ coordinates, slug, title, hasStory }) => ({
                type: 'Feature',
                properties: { slug, title, hasStory },
                geometry: { type: 'Point', coordinates },
            })),
        });
    }, [map, places]);

    useEffect(() => {
        if (!map) return;
        const show = (layers: string[], property: string, values: (string | null)[]) => {
            for (const layer of layers) {
                map.setFilter(layer, period && ['in', ['get', property], ['literal', values.filter((v) => v !== null)]]);
            }
        };
        show([COUNTRY_LAYER], 'code', shown.map((place) => place.country));
        show([REGION_LAYER, REGION_OUTLINE_LAYER], 'code', shown.map((place) => place.region));
        show([PLACE_LAYER, PLACE_LABEL_LAYER], 'slug', shown.map((place) => place.slug));
    }, [map, period, shown]);

    const overview = pathname === '/been';
    useEffect(() => {
        if (!map || !overview || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

        let timer: ReturnType<typeof setTimeout>;
        let frame = 0;
        const spin = (previous: number) => {
            frame = requestAnimationFrame((now) => {
                if (map.getZoom() <= SPIN_MAX_ZOOM && !map.isMoving()) {
                    const { lng, lat } = map.getCenter();
                    // Hidden tabs pause animation frames, so limit the step after coming back.
                    const seconds = Math.min(now - previous, 100) / 1000;
                    map.setCenter([lng - SPIN_DEGREES_PER_SECOND * seconds, lat]);
                }
                spin(now);
            });
        };
        const restart = () => {
            clearTimeout(timer);
            cancelAnimationFrame(frame);
            timer = setTimeout(() => spin(performance.now()), IDLE_MS);
        };
        restart();
        for (const type of INPUT_EVENTS) window.addEventListener(type, restart, { passive: true });
        return () => {
            clearTimeout(timer);
            cancelAnimationFrame(frame);
            for (const type of INPUT_EVENTS) window.removeEventListener(type, restart);
        };
    }, [map, overview]);

    const selected = places.find((place) => place.slug === selectedSlug && (place.hasStory || editable));
    useEffect(() => {
        if (!map) return;
        if (!selected) {
            map.easeTo({ padding: NO_PADDING });
            return;
        }

        map.setFeatureState({ source: 'places', id: selected.slug }, { selected: true });
        map.flyTo({
            center: selected.coordinates,
            zoom: Math.max(map.getZoom(), PLACE_ZOOM[selected.type]),
            padding: panelPadding(),
        });
        return () => {
            // The map may already be gone when leaving the page.
            if (map.getSource('places')) {
                map.setFeatureState({ source: 'places', id: selected.slug }, { selected: false });
            }
        };
    }, [map, selected]);

    return (
        <div className="globe relative h-full w-full overflow-hidden">
            <div ref={containerRef} className="h-full w-full" />

            {failed && (
                <p className="absolute inset-0 flex items-center justify-center px-6 text-center text-[#9b9c9d]">
                    The map could not be loaded. It needs a browser with WebGL enabled.
                </p>
            )}

            {tooltip && (
                <HoverCard tooltip={tooltip} width={containerRef.current?.clientWidth ?? 0}
                    photos={places.find((place) => place.slug === tooltip.slug)?.preview ?? []} />
            )}

            <Timeline places={places} shown={shown} period={period} onChange={setPeriod} />

            {editable && (
                <div className="absolute right-4 bottom-52 z-10 flex flex-col gap-2 sm:bottom-24">
                    <Link href="/been/new" aria-label="Add a place" title="Add a place"
                        className={`${buttonClass} !bg-[#ffcb05] !text-black`}>
                        <MapPinPlus size={17} />
                    </Link>
                    <Link href="/been/manage" aria-label="Manage places" title="Manage places"
                        className={buttonClass}>
                        <List size={16} />
                    </Link>
                </div>
            )}
        </div>
    );
}

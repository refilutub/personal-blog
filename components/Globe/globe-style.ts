import type { ExpressionSpecification, StyleSpecification } from 'maplibre-gl';

const COLORS = {
    land: '#263040',
    wood: '#24343c',
    ice: '#3a4658',
    water: '#111a28',
    border: '#55637a',
    road: '#36435a',
    label: '#aab6c8',
    labelHalo: '#131b28',
    visited: '#FFCB05',
};

const label: ExpressionSpecification = ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']];
const hovered: ExpressionSpecification = ['boolean', ['feature-state', 'hover'], false];
const selected: ExpressionSpecification = ['boolean', ['feature-state', 'selected'], false];

export const PLACE_LAYER = 'places';
export const REGION_LAYER = 'visited-regions';
export const COUNTRY_LAYER = 'visited-countries';
export const REGION_OUTLINE_LAYER = 'region-outline';
export const PLACE_LABEL_LAYER = 'place-labels';

// Globe.tsx fills these sources and refreshes them after an edit.
const EMPTY = { type: 'FeatureCollection' as const, features: [] };

export const globeStyle: StyleSpecification = {
    version: 8,
    projection: { type: 'globe' },
    sky: {
        'sky-color': '#0c1220',
        'horizon-color': '#3d5f94',
        'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 0.9, 4, 0.7, 6, 0],
    },
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
        base: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
        countries: {
            type: 'geojson',
            data: EMPTY,
            promoteId: 'code',
            // The shapes are already simplified. Doing it again here makes them overlap
            // themselves, which shows up as stray lines.
            tolerance: 0,
            attribution: 'Natural Earth',
        },
        regions: { type: 'geojson', data: EMPTY, promoteId: 'code', tolerance: 0 },
        places: {
            type: 'geojson',
            data: EMPTY,
            promoteId: 'slug',
        },
        picked: { type: 'geojson', data: EMPTY },
    },
    layers: [
        { id: 'land', type: 'background', paint: { 'background-color': COLORS.land } },
        {
            id: 'wood', type: 'fill', source: 'base', 'source-layer': 'landcover',
            filter: ['==', ['get', 'class'], 'wood'],
            paint: { 'fill-color': COLORS.wood, 'fill-opacity': 0.6 },
        },
        {
            id: 'ice', type: 'fill', source: 'base', 'source-layer': 'landcover',
            filter: ['==', ['get', 'class'], 'ice'],
            paint: { 'fill-color': COLORS.ice },
        },
        {
            id: COUNTRY_LAYER, type: 'fill', source: 'countries',
            paint: {
                'fill-color': COLORS.visited,
                'fill-opacity': ['case', hovered, 0.24, 0.16],
            },
        },
        {
            id: REGION_LAYER, type: 'fill', source: 'regions',
            paint: {
                'fill-color': COLORS.visited,
                // Fade out when zoomed in, so streets stay readable.
                'fill-opacity': ['interpolate', ['linear'], ['zoom'],
                    6, ['case', hovered, 0.85, 0.65],
                    11, ['case', hovered, 0.2, 0.14]],
            },
        },
        // Water sits above the highlights, so they follow the detailed coastline.
        {
            id: 'water', type: 'fill', source: 'base', 'source-layer': 'water',
            paint: { 'fill-color': COLORS.water },
        },
        {
            id: REGION_OUTLINE_LAYER, type: 'line', source: 'regions',
            paint: { 'line-color': COLORS.visited, 'line-opacity': 0.7, 'line-width': 0.8 },
        },
        {
            id: 'roads', type: 'line', source: 'base', 'source-layer': 'transportation', minzoom: 6,
            filter: ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], true, false],
            paint: {
                'line-color': COLORS.road,
                'line-width': ['interpolate', ['exponential', 1.4], ['zoom'], 6, 0.5, 14, 5],
            },
        },
        {
            id: 'streets', type: 'line', source: 'base', 'source-layer': 'transportation', minzoom: 11,
            filter: ['match', ['get', 'class'], ['secondary', 'tertiary', 'minor'], true, false],
            paint: {
                'line-color': COLORS.road,
                'line-width': ['interpolate', ['exponential', 1.4], ['zoom'], 11, 0.4, 16, 5],
            },
        },
        {
            id: 'country-borders', type: 'line', source: 'base', 'source-layer': 'boundary',
            filter: ['all',
                ['==', ['get', 'admin_level'], 2],
                ['!=', ['get', 'maritime'], 1],
                ['!=', ['get', 'disputed'], 1]],
            paint: {
                'line-color': COLORS.border,
                'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.4, 6, 1.4],
            },
        },
        {
            id: 'city-labels', type: 'symbol', source: 'base', 'source-layer': 'place', minzoom: 4,
            filter: ['any',
                ['==', ['get', 'class'], 'city'],
                ['all', ['==', ['get', 'class'], 'town'], ['>=', ['zoom'], 8]]],
            layout: {
                'text-field': label,
                'text-font': ['Noto Sans Regular'],
                'text-size': ['interpolate', ['linear'], ['zoom'], 4, 10, 10, 15],
                'symbol-sort-key': ['get', 'rank'],
            },
            paint: { 'text-color': COLORS.label, 'text-halo-color': COLORS.labelHalo, 'text-halo-width': 1.2 },
        },
        {
            id: 'country-labels', type: 'symbol', source: 'base', 'source-layer': 'place', minzoom: 2, maxzoom: 7,
            filter: ['==', ['get', 'class'], 'country'],
            layout: {
                'text-field': label,
                'text-font': ['Noto Sans Bold'],
                'text-size': ['interpolate', ['linear'], ['zoom'], 2, 10, 6, 16],
                'text-max-width': 7,
                'symbol-sort-key': ['get', 'rank'],
            },
            paint: { 'text-color': '#e4eaf3', 'text-halo-color': COLORS.labelHalo, 'text-halo-width': 1.3 },
        },
        {
            id: PLACE_LAYER, type: 'circle', source: 'places',
            paint: {
                'circle-color': ['case', selected, '#ffffff', COLORS.visited],
                'circle-stroke-color': ['case', selected, COLORS.visited, '#ffffff'],
                'circle-stroke-width': ['case', ['get', 'hasStory'], 2, 1],
                'circle-opacity': ['case', ['get', 'hasStory'], 1, 0.6],
                'circle-stroke-opacity': ['case', ['get', 'hasStory'], 1, 0.6],
                'circle-radius': ['interpolate', ['linear'], ['zoom'],
                    1, ['case', ['any', hovered, selected], 5, ['get', 'hasStory'], 3.5, 2],
                    6, ['case', ['any', hovered, selected], 10, ['get', 'hasStory'], 7, 4.5]],
            },
        },
        {
            id: PLACE_LABEL_LAYER, type: 'symbol', source: 'places', minzoom: 4,
            layout: {
                'text-field': ['get', 'title'],
                'text-font': ['Noto Sans Bold'],
                'text-size': ['interpolate', ['linear'], ['zoom'], 4, 11, 10, 15],
                'text-variable-anchor': ['top', 'bottom', 'left', 'right'],
                'text-radial-offset': 0.9,
            },
            paint: { 'text-color': '#ffffff', 'text-halo-color': COLORS.labelHalo, 'text-halo-width': 1.5 },
        },
        // The position being chosen in the editor.
        {
            id: 'picked', type: 'circle', source: 'picked',
            paint: {
                'circle-color': '#ff5a5f',
                'circle-radius': 9,
                'circle-stroke-color': '#ffffff',
                'circle-stroke-width': 3,
            },
        },
    ],
};

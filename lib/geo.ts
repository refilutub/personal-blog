import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

type Position = [number, number];
type Ring = Position[];

export interface Shape {
    type: 'Feature';
    properties: { code: string; name: string; country?: string; slug?: string };
    geometry:
        | { type: 'Polygon'; coordinates: Ring[] }
        | { type: 'MultiPolygon'; coordinates: Ring[][] };
}

const GEO_DIR = join(process.cwd(), 'data', 'geo');

// Shapes are simplified, so a seaside town can fall just outside. Accept the nearest shape
// within this many degrees (about 30 km).
const MAX_OFFSET = 0.3;

const cache = new Map<string, Promise<Shape[]>>();

function loadShapes(file: string): Promise<Shape[]> {
    let shapes = cache.get(file);
    if (!shapes) {
        shapes = readFile(join(GEO_DIR, file), 'utf8').then(
            (text) => JSON.parse(text).features,
            (error: NodeJS.ErrnoException) => {
                // A few territories have no regions.
                if (error.code === 'ENOENT') return [];
                cache.delete(file);
                throw error;
            },
        );
        cache.set(file, shapes);
    }
    return shapes;
}

const polygonsOf = ({ geometry }: Shape): Ring[][] =>
    geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;

function insideRing([x, y]: Position, ring: Ring): boolean {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i];
        const [xj, yj] = ring[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
}

const contains = (shape: Shape, point: Position) =>
    polygonsOf(shape).some(([outer, ...holes]) =>
        insideRing(point, outer) && !holes.some((hole) => insideRing(point, hole)));

function distance(shape: Shape, [x, y]: Position): number {
    const scale = Math.cos((y * Math.PI) / 180);
    let best = Infinity;
    for (const ring of polygonsOf(shape).flat()) {
        for (let i = 1; i < ring.length; i++) {
            const ax = (ring[i - 1][0] - x) * scale;
            const ay = ring[i - 1][1] - y;
            const dx = (ring[i][0] - x) * scale - ax;
            const dy = ring[i][1] - y - ay;
            const length = dx * dx + dy * dy;
            const t = length ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / length)) : 0;
            best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
        }
    }
    return best;
}

function findShape(shapes: Shape[], point: Position): Shape | null {
    const match = shapes.find((shape) => contains(shape, point));
    if (match) return match;

    let nearest: Shape | null = null;
    let best = MAX_OFFSET;
    for (const shape of shapes) {
        const offset = distance(shape, point);
        if (offset < best) [nearest, best] = [shape, offset];
    }
    return nearest;
}

interface Location {
    country: Shape | null;
    region: Shape | null;
}

const locations = new Map<string, Promise<Location>>();

/** Finds the country and region that contain a point. */
export function locate(point: Position): Promise<Location> {
    const key = point.join();
    let location = locations.get(key);
    if (!location) {
        location = search(point);
        location.catch(() => locations.delete(key));
        locations.set(key, location);
    }
    return location;
}

async function search(point: Position): Promise<Location> {
    const country = findShape(await loadShapes('countries.json'), point);
    if (!country) return { country: null, region: null };
    const regions = await loadShapes(join('regions', `${country.properties.code}.json`));
    return { country, region: findShape(regions, point) };
}

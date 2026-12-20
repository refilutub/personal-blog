import { canEdit } from '@/lib/editing';
import { getVisitedShapes } from '@/lib/places';

// Places can change while the site is running, so never serve a build-time copy.
export const dynamic = 'force-dynamic';

export async function GET(_request: Request, { params }: { params: Promise<{ layer: string }> }) {
    const { layer } = await params;
    if (layer !== 'countries' && layer !== 'regions') return new Response('Not found', { status: 404 });

    const shapes = await getVisitedShapes(await canEdit());
    return Response.json(
        { type: 'FeatureCollection', features: shapes[layer] },
        { headers: { 'Cache-Control': 'no-cache' } },
    );
}

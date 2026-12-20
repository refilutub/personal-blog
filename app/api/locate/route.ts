import { canEdit } from '@/lib/editing';
import { locate } from '@/lib/geo';

/** Tells the editor which region and country a point is in. */
export async function GET(request: Request) {
    if (!await canEdit()) return new Response('Not found', { status: 404 });
    const query = new URL(request.url).searchParams;
    const { country, region } = await locate([Number(query.get('lng')), Number(query.get('lat'))]);
    return Response.json({
        country: country?.properties.name ?? null,
        region: region?.properties.name ?? null,
    });
}

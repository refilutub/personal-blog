import { canEdit } from '@/lib/editing';
import { readPhoto } from '@/lib/places';

const TYPES: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    avif: 'image/avif',
    gif: 'image/gif',
};

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string; file: string }> }) {
    const { slug, file } = await params;
    const photo = await readPhoto(slug, file, await canEdit());
    if (!photo) return new Response('Not found', { status: 404 });

    const extension = file.split('.').pop()?.toLowerCase() ?? '';
    return new Response(new Uint8Array(photo), {
        headers: {
            'Content-Type': TYPES[extension] ?? 'application/octet-stream',
            // Photo links carry a version, so a replaced photo gets a new address.
            'Cache-Control': 'public, max-age=31536000, immutable',
            'X-Content-Type-Options': 'nosniff',
        },
    });
}

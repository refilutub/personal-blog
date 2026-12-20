import sharp from 'sharp';
import { canEdit } from '@/lib/editing';
import { allPhotos, getPlace, readPhoto } from '@/lib/places';

/** The cover photo as a 1200x630 JPEG, the size and format that every chat app can show. */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
    const { slug } = await params;
    const place = await getPlace(slug);
    const cover = place && allPhotos(place)[0];
    const photo = cover && await readPhoto(slug, cover.name, await canEdit());
    if (!photo) return new Response('Not found', { status: 404 });

    const image = await sharp(photo).rotate().resize(1200, 630, { fit: 'cover' }).jpeg({ quality: 80 }).toBuffer();
    return new Response(new Uint8Array(image), {
        headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=86400' },
    });
}

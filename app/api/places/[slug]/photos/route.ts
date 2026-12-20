import { addPhoto } from '@/lib/edit-places';
import { refuseEdit, respond } from '@/lib/editing';

/** The request body is the photo itself; its original file name is in `?name=`. */
export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
    return await refuseEdit(request) ?? respond(async () => {
        const name = new URL(request.url).searchParams.get('name') ?? 'photo';
        return addPhoto((await params).slug, name, await request.arrayBuffer());
    });
}

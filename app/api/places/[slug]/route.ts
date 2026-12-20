import { updatePlace } from '@/lib/edit-places';
import { refuseEdit, respond } from '@/lib/editing';

export async function PUT(request: Request, { params }: { params: Promise<{ slug: string }> }) {
    return await refuseEdit(request)
        ?? respond(async () => updatePlace((await params).slug, await request.json()));
}

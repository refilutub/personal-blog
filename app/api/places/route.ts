import { createPlace, deletePlaces } from '@/lib/edit-places';
import { refuseEdit, respond } from '@/lib/editing';

export async function POST(request: Request) {
    return await refuseEdit(request) ?? respond(async () => createPlace(await request.json()));
}

export async function DELETE(request: Request) {
    return await refuseEdit(request) ?? respond(async () => deletePlaces((await request.json()).slugs));
}

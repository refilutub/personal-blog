import { notFound } from 'next/navigation';
import PlaceEditor from '@/components/Editor/PlaceEditor';
import { canEdit } from '@/lib/editing';
import { getPlace } from '@/lib/places';

export default async function EditPlacePage({ params }: { params: Promise<{ slug: string }> }) {
    const place = await canEdit() && await getPlace(decodeURIComponent((await params).slug));
    if (!place) notFound();
    return <PlaceEditor key={place.slug} place={place} />;
}

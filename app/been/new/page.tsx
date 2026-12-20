import { notFound } from 'next/navigation';
import PlaceEditor from '@/components/Editor/PlaceEditor';
import { canEdit } from '@/lib/editing';

export default async function NewPlacePage() {
    if (!await canEdit()) notFound();
    return <PlaceEditor />;
}

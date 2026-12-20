'use client';

import { Trash2, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { usePick } from '@/components/Globe/PickContext';
import PlacePanel from '@/components/Place/PlacePanel';
import type { Place } from '@/lib/places';
import { deletePlaces, send } from './api';
import StoryFields, { fieldClass, labelClass, type EditorPhoto } from './StoryFields';

interface EditorVisit {
    /** Tells visits apart while their dates are being typed. */
    id: number;
    date: string;
    body: string;
    photos: EditorPhoto[];
    /** Whether its story can be seen. */
    open: boolean;
}

const emptyVisit = (id: number): EditorVisit => ({ id, date: '', body: '', photos: [], open: false });
const hasContent = (visit: { body: string; photos: unknown[] }) => Boolean(visit.body.trim()) || visit.photos.length > 0;

const TYPES = [
    { value: 'city', label: 'City or spot' },
    { value: 'region', label: 'Whole region' },
    { value: 'country', label: 'Whole country' },
] as const;

export default function PlaceEditor({ place }: { place?: Place }) {
    const router = useRouter();
    const { picked, setPicked } = usePick();
    const [title, setTitle] = useState(place?.title ?? '');
    const [type, setType] = useState<Place['type']>(place?.type ?? 'city');
    // Always keep one visit to fill in.
    const [visits, setVisits] = useState<EditorVisit[]>(() => place?.visits.length
        ? place.visits.map((visit, id) => ({ ...visit, id, open: hasContent(visit) }))
        : [emptyVisit(0)]);
    const [body, setBody] = useState(place?.body ?? '');
    const [draft, setDraft] = useState(place?.draft ?? false);
    const [photos, setPhotos] = useState<EditorPhoto[]>(place?.photos ?? []);
    const [removed, setRemoved] = useState<string[]>([]);
    const [area, setArea] = useState('');
    const [dirty, setDirty] = useState(false);
    const [status, setStatus] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    // Set after the first step of saving a new place, so a retry doesn't create it twice.
    const slugRef = useRef(place?.slug);

    const [startLng, startLat] = place?.coordinates ?? [];
    useEffect(() => {
        setPicked(startLng !== undefined && startLat !== undefined ? [startLng, startLat] : null);
        return () => setPicked(null);
    }, [setPicked, startLng, startLat]);

    useEffect(() => {
        if (!picked) return;
        const controller = new AbortController();
        fetch(`/api/locate?lng=${picked[0]}&lat=${picked[1]}`, { signal: controller.signal })
            .then((response) => response.json())
            .then(({ region, country }) =>
                setArea([region, country].filter(Boolean).join(', ') || 'Not in any country'))
            .catch(() => { /* A newer position replaced this one. */ });
        return () => controller.abort();
    }, [picked]);

    const moved = picked && (picked[0] !== startLng || picked[1] !== startLat);
    const unsaved = !status && (dirty || Boolean(moved));
    const change = <T,>(set: (value: T) => void) => (value: T) => {
        set(value);
        setDirty(true);
    };
    const changePhotos = change(setPhotos);

    const changeVisit = (id: number, changes: Partial<EditorVisit>) =>
        change(setVisits)(visits.map((visit) => (visit.id === id ? { ...visit, ...changes } : visit)));

    /** Stored photos are deleted when the place is saved. */
    const discard = (gone: EditorPhoto[]) => {
        setRemoved([...removed, ...gone.flatMap((photo) => photo.name ?? [])]);
        for (const photo of gone) if (photo.file) URL.revokeObjectURL(photo.url);
    };
    const removeVisit = (visit: EditorVisit) => {
        if (hasContent(visit)
            && !window.confirm(`Remove the visit ${visit.date} with its story and photos?`)) return;
        discard(visit.photos);
        const left = visits.filter((item) => item !== visit);
        change(setVisits)(left.length ? left : [emptyVisit(visit.id + 1)]);
    };

    const save = async (event: React.FormEvent) => {
        event.preventDefault();
        setError(null);
        if (!picked) return setError('Click the map to choose where the place is');

        const filled = visits.filter((visit) => visit.date || hasContent(visit));
        if (filled.some((visit) => !visit.date)) return setError('Give every visit with a story a date');

        const entry = {
            title, type, coordinates: picked, body, draft,
            visits: filled.map(({ date, body }) => ({ date, body, photos: [] as string[] })),
            photos: [] as string[], removedPhotos: [] as string[],
        };
        try {
            setStatus('Saving…');
            // New places stay hidden until their photos are uploaded.
            slugRef.current ??= (await send<{ slug: string }>('POST', '/api/places', { ...entry, draft: true })).slug;
            const url = `/api/places/${encodeURIComponent(slugRef.current)}`;

            const waiting = [photos, ...filled.map((visit) => visit.photos)].flat().filter((photo) => !photo.name).length;
            let done = 0;
            /** Uploads the new photos of one gallery, noting each one so a retry doesn't send it again. */
            const upload = async (gallery: EditorPhoto[], note: (photos: EditorPhoto[]) => void) => {
                const uploaded = [...gallery];
                for (const [index, { name: stored, file, url: preview }] of gallery.entries()) {
                    if (stored || !file) continue;
                    setStatus(`Uploading photo ${++done} of ${waiting}…`);
                    const { name } = await send<{ name: string }>(
                        'POST', `${url}/photos?name=${encodeURIComponent(file.name)}`, file);
                    uploaded[index] = { name, url: preview, file };
                    note([...uploaded]);
                }
                return uploaded.flatMap((photo) => photo.name ?? []);
            };
            entry.photos = await upload(photos, changePhotos);
            for (const [index, { id, photos }] of filled.entries()) {
                entry.visits[index].photos = await upload(photos, (next) => setVisits((current) =>
                    current.map((visit) => (visit.id === id ? { ...visit, photos: next } : visit))));
            }

            setStatus('Saving…');
            await send('PUT', url, { ...entry, removedPhotos: removed });
            router.push([entry, ...entry.visits].some(hasContent) ? `/been/${encodeURIComponent(slugRef.current)}` : '/been');
            router.refresh();
        } catch (problem) {
            setError(problem instanceof Error ? problem.message : 'Could not save');
            setStatus(null);
        }
    };

    const onDelete = async () => {
        if (!place || !window.confirm(`Delete "${place.title}" with its text and photos?`)) return;
        try {
            setStatus('Deleting…');
            await deletePlaces([place.slug]);
            router.push('/been');
            router.refresh();
        } catch (problem) {
            setError(problem instanceof Error ? problem.message : 'Could not delete');
            setStatus(null);
        }
    };

    return (
        <PlacePanel title={place ? `Edit ${place.title}` : 'New place'} unsaved={unsaved}>
            <form onSubmit={save} className="flex flex-col gap-4">
                <div className="rounded-xl bg-white/5 px-3 py-2 text-sm">
                    {picked ? (
                        <>
                            <div>{area || 'Looking up the region…'}</div>
                            <div className="text-white/50">
                                {picked[1].toFixed(4)}, {picked[0].toFixed(4)} · click the map to move it
                            </div>
                        </>
                    ) : 'Click the map to choose where the place is'}
                </div>

                <label>
                    <span className={labelClass}>Name</span>
                    <input className={fieldClass} value={title} required
                        onChange={(event) => change(setTitle)(event.target.value)} />
                </label>

                <div>
                    <label>
                        <span className={labelClass}>What is it?</span>
                        <select className={`${fieldClass} [&>option]:bg-[#1a2230]`} value={type}
                            onChange={(event) => change(setType)(event.target.value as Place['type'])}>
                            {TYPES.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                        </select>
                    </label>
                </div>

                <StoryFields photoLabel="Photos · the first 3 show when hovering" storyLabel="Story, in Markdown"
                    photos={photos} body={body} images={place?.images ?? []}
                    onPhotos={changePhotos} onBody={change(setBody)}
                    onRemovePhoto={(photo) => {
                        discard([photo]);
                        changePhotos(photos.filter((item) => item !== photo));
                    }} />

                <div>
                    <span className={labelClass}>Visits · each one can have its own story</span>
                    <div className="flex flex-col gap-2">
                        {visits.map((visit, index) => (
                            <div key={visit.id} role="group" aria-label={`Visit ${index + 1}`}
                                className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/5 p-2">
                                <div className="flex items-center gap-2">
                                    <input className={`${fieldClass} min-w-0 flex-1`} value={visit.date}
                                        placeholder="2025-05" aria-label={`Date of visit ${index + 1}`}
                                        onChange={(event) =>
                                            changeVisit(visit.id, { date: event.target.value.trim() })} />
                                    {!visit.open && (
                                        <button type="button" onClick={() => changeVisit(visit.id, { open: true })}
                                            className="rounded-xl px-2 py-2 text-sm text-[#ffcb05] hover:bg-white/10">
                                            + Own story
                                        </button>
                                    )}
                                    {(visits.length > 1 || visit.date || hasContent(visit)) && (
                                        <button type="button" aria-label={`Remove visit ${index + 1}`}
                                            onClick={() => removeVisit(visit)}
                                            className="p-1.5 text-white/50 hover:text-white">
                                            <X size={16} />
                                        </button>
                                    )}
                                </div>
                                {visit.open && (
                                    <StoryFields photoLabel="Photos of this visit" storyLabel="Story of this visit"
                                        photos={visit.photos} body={visit.body} images={place?.images ?? []}
                                        onPhotos={(next) => changeVisit(visit.id, { photos: next })}
                                        onBody={(next) => changeVisit(visit.id, { body: next })}
                                        onRemovePhoto={(photo) => {
                                            discard([photo]);
                                            changeVisit(visit.id, {
                                                photos: visit.photos.filter((item) => item !== photo),
                                            });
                                        }} />
                                )}
                            </div>
                        ))}
                        <button type="button"
                            onClick={() => change(setVisits)([
                                ...visits, emptyVisit(Math.max(...visits.map((visit) => visit.id)) + 1),
                            ])}
                            className="rounded-xl border border-dashed border-white/25 px-3 py-2 text-sm text-white/60
                                hover:border-white/50">
                            + Add visit
                        </button>
                    </div>
                </div>

                <label className="flex items-center gap-2 text-sm text-white/80">
                    <input type="checkbox" checked={draft} className="accent-[#ffcb05]"
                        onChange={(event) => change(setDraft)(event.target.checked)} />
                    Draft, hidden on the public site
                </label>

                {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
                <div className="flex gap-2">
                    <button type="submit" disabled={status !== null}
                        className="flex-1 rounded-xl bg-[#ffcb05] px-4 py-2 font-medium text-black disabled:opacity-60">
                        {status ?? 'Save'}
                    </button>
                    {place && (
                        <button type="button" aria-label="Delete place" disabled={status !== null} onClick={onDelete}
                            className="rounded-xl bg-white/10 px-3 text-red-300 hover:bg-white/20 disabled:opacity-60">
                            <Trash2 size={18} />
                        </button>
                    )}
                </div>
            </form>
        </PlacePanel>
    );
}

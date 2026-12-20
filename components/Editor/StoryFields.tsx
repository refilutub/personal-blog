'use client';

import { ChevronLeft, ChevronRight, ImagePlus, X } from 'lucide-react';
import { useId, useState } from 'react';
import Story from '@/components/Place/Story';
import type { Photo } from '@/lib/places';

export interface EditorPhoto {
    /** The stored file name; missing until the photo is uploaded. */
    name?: string;
    url: string;
    file?: File;
}

export const fieldClass = `w-full rounded-xl border border-white/15 bg-black/20 px-3 py-2 text-white outline-none
    placeholder:text-white/30 focus:border-[#ffcb05]`;
export const labelClass = 'mb-1 block text-sm text-white/60';
const photoButton = 'flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white disabled:opacity-30';

interface Props {
    photoLabel: string;
    storyLabel: string;
    photos: EditorPhoto[];
    body: string;
    /** The stored photos that the text can show. */
    images: Photo[];
    onPhotos: (photos: EditorPhoto[]) => void;
    onRemovePhoto: (photo: EditorPhoto) => void;
    onBody: (body: string) => void;
}

/** The photos and text of a place or of one visit. */
export default function StoryFields({
    photoLabel, storyLabel, photos, body, images, onPhotos, onRemovePhoto, onBody,
}: Props) {
    const id = useId();
    const [preview, setPreview] = useState(false);

    const move = (index: number, by: number) => {
        const next = [...photos];
        [next[index], next[index + by]] = [next[index + by], next[index]];
        onPhotos(next);
    };

    return (
        <>
            <div>
                <span className={labelClass}>{photoLabel}</span>
                <div className="grid grid-cols-3 gap-2">
                    {photos.map((photo, index) => (
                        <div key={photo.url} className="relative aspect-square overflow-hidden rounded-xl bg-white/5">
                            {/* eslint-disable-next-line @next/next/no-img-element -- may be a local file */}
                            <img src={photo.url} alt={`Photo ${index + 1}`} className="h-full w-full object-cover" />
                            <button type="button" aria-label={`Remove photo ${index + 1}`}
                                className={`${photoButton} absolute top-1 right-1`} onClick={() => onRemovePhoto(photo)}>
                                <X size={13} />
                            </button>
                            <div className="absolute inset-x-1 bottom-1 flex justify-between">
                                <button type="button" aria-label={`Move photo ${index + 1} earlier`}
                                    className={photoButton} disabled={index === 0} onClick={() => move(index, -1)}>
                                    <ChevronLeft size={13} />
                                </button>
                                <button type="button" aria-label={`Move photo ${index + 1} later`}
                                    className={photoButton} disabled={index === photos.length - 1}
                                    onClick={() => move(index, 1)}>
                                    <ChevronRight size={13} />
                                </button>
                            </div>
                        </div>
                    ))}
                    <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1
                        rounded-xl border border-dashed border-white/25 text-xs text-white/60
                        focus-within:border-[#ffcb05] hover:border-white/50">
                        <ImagePlus size={20} />
                        Add photos
                        {/* Listing the types makes iPhones convert HEIC photos to JPEG. */}
                        <input type="file" multiple accept="image/jpeg,image/png,image/webp" className="sr-only"
                            onChange={(event) => {
                                const files = [...event.target.files ?? []];
                                event.target.value = '';
                                onPhotos([...photos, ...files.map((file) => ({
                                    file, url: URL.createObjectURL(file),
                                }))]);
                            }} />
                    </label>
                </div>
            </div>

            <div>
                <div className="mb-1 flex justify-between text-sm">
                    <label htmlFor={id} className="text-white/60">{storyLabel}</label>
                    <button type="button" className="text-[#ffcb05]" onClick={() => setPreview(!preview)}>
                        {preview ? 'Write' : 'Preview'}
                    </button>
                </div>
                {preview
                    ? <div className="rounded-xl bg-black/20 p-3"><Story body={body} images={images} /></div>
                    : <textarea id={id} rows={8} className={fieldClass} value={body}
                        onChange={(event) => onBody(event.target.value)} />}
            </div>
        </>
    );
}

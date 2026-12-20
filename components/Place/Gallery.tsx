'use client';

import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import Image from 'next/image';
import { useRef, useState } from 'react';
import type { Photo } from '@/lib/places';

const SWIPE_DISTANCE = 50;
const buttonClass = `absolute z-10 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white
    backdrop-blur-md transition-colors hover:bg-white/25`;

export default function Gallery({ title, photos }: { title: string; photos: Photo[] }) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const touchStart = useRef<number | null>(null);
    const [current, setCurrent] = useState<number | null>(null);
    if (!photos.length) return null;

    const open = (index: number) => {
        setCurrent(index);
        dialogRef.current?.showModal();
    };
    const step = (by: number) =>
        setCurrent((index) => (index === null ? null : (index + by + photos.length) % photos.length));
    const close = () => dialogRef.current?.close();
    const label = (index: number) => `${title}, photo ${index + 1} of ${photos.length}`;

    return (
        <>
            <div className="mb-5 grid grid-cols-3 gap-1.5 overflow-hidden rounded-2xl">
                {photos.map((photo, index) => (
                    <button key={photo.name} type="button" aria-label={`Open ${label(index)}`}
                        onClick={() => open(index)}
                        className={`group relative overflow-hidden bg-white/5 ${
                            index === 0 ? 'col-span-3 aspect-[3/2]' : 'aspect-square'}`}>
                        <Image src={photo.url} alt="" fill sizes={index === 0 ? '420px' : '140px'}
                            className="object-cover transition-transform duration-300 group-hover:scale-105" />
                    </button>
                ))}
            </div>

            <dialog ref={dialogRef} aria-label={`${title} photos`}
                onClose={() => setCurrent(null)}
                onKeyDown={(event) => {
                    if (event.key === 'ArrowLeft') step(-1);
                    if (event.key === 'ArrowRight') step(1);
                }}
                onTouchStart={(event) => { touchStart.current = event.touches[0].clientX; }}
                onTouchEnd={(event) => {
                    if (touchStart.current === null) return;
                    const moved = event.changedTouches[0].clientX - touchStart.current;
                    touchStart.current = null;
                    if (Math.abs(moved) > SWIPE_DISTANCE) step(moved > 0 ? -1 : 1);
                }}
                className="h-dvh max-h-none w-screen max-w-none bg-black/90 backdrop:bg-transparent">
                {current !== null && (
                    <>
                        <Image key={photos[current].name} src={photos[current].url} alt={label(current)} fill
                            sizes="100vw" className="object-contain p-2 sm:p-14" />
                        <p className="absolute inset-x-0 bottom-4 text-center text-sm text-white/70">
                            {current + 1} / {photos.length}
                        </p>
                        {photos.length > 1 && (
                            <>
                                <button type="button" aria-label="Previous photo" onClick={() => step(-1)}
                                    className={`${buttonClass} top-1/2 left-3 -translate-y-1/2`}>
                                    <ChevronLeft size={22} />
                                </button>
                                <button type="button" aria-label="Next photo" onClick={() => step(1)}
                                    className={`${buttonClass} top-1/2 right-3 -translate-y-1/2`}>
                                    <ChevronRight size={22} />
                                </button>
                            </>
                        )}
                    </>
                )}
                <button type="button" aria-label="Close photos" onClick={close}
                    className={`${buttonClass} top-3 right-3`}>
                    <X size={20} />
                </button>
            </dialog>
        </>
    );
}

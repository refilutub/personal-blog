'use client';

import { X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

interface Props {
    title: string;
    subtitle?: string;
    /** Shown next to the close button. */
    action?: React.ReactNode;
    /** Asks before closing, so typed text isn't lost. */
    unsaved?: boolean;
    children: React.ReactNode;
}

/** A side panel on wide screens and a bottom sheet on phones. Globe.tsx leaves room for it. */
export default function PlacePanel({ title, subtitle, action, unsaved = false, children }: Props) {
    const router = useRouter();

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            // An open photo handles Escape itself.
            if (event.key === 'Escape' && !unsaved && !document.querySelector('dialog[open]')) router.push('/been');
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [router, unsaved]);

    return (
        <aside
            aria-label={title}
            className="absolute inset-x-2 bottom-12 z-20 flex h-[55dvh] flex-col overflow-hidden rounded-3xl border
                border-white/10 bg-[#1a2230]/85 text-white shadow-2xl backdrop-blur-xl
                md:inset-x-auto md:top-18 md:left-5 md:h-auto md:w-[420px]"
        >
            <header className="flex items-start justify-between gap-4 px-5 pt-5 pb-3">
                <div className="min-w-0">
                    <h1 className="text-2xl font-bold break-words">{title}</h1>
                    {subtitle && <p className="mt-1 text-sm text-white/60">{subtitle}</p>}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    {action}
                    <Link href="/been" aria-label="Close"
                        onClick={(event) => {
                            if (unsaved && !window.confirm('Close without saving?')) event.preventDefault();
                        }}
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10
                            transition-colors hover:bg-white/20">
                        <X size={16} />
                    </Link>
                </div>
            </header>
            {/* "relative" keeps hidden inputs inside the scroll area, or they would push the header out of view. */}
            <div className="relative flex-1 overflow-y-auto overscroll-contain [scrollbar-color:rgb(255_255_255/0.25)_transparent] px-5 pb-6">{children}</div>
        </aside>
    );
}

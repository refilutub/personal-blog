'use client';

import { createContext, useContext, useState } from 'react';

type Position = [number, number] | null;

const PickContext = createContext<{ picked: Position; setPicked: (position: Position) => void } | null>(null);

/** Shares the position chosen on the map between the globe and the editor. */
export function PickProvider({ children }: { children: React.ReactNode }) {
    const [picked, setPicked] = useState<Position>(null);
    return <PickContext value={{ picked, setPicked }}>{children}</PickContext>;
}

export function usePick() {
    const context = useContext(PickContext);
    if (!context) throw new Error('usePick needs a PickProvider');
    return context;
}

import { headers } from 'next/headers';

const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

/**
 * Editing is only possible on your own computer, with `npm run dev`. That script listens on
 * localhost only, so nobody else on the network can reach it. The deployed site is read-only.
 */
export async function canEdit(): Promise<boolean> {
    if (process.env.NODE_ENV !== 'development') return false;
    return LOCAL_HOST.test((await headers()).get('host') ?? '');
}

/** Returns an error response unless the request may change places. */
export async function refuseEdit(request: Request): Promise<Response | null> {
    // Without this check, any website open in the same browser could send changes.
    const origin = request.headers.get('origin') ?? '';
    const sameSite = URL.canParse(origin) && new URL(origin).host === request.headers.get('host');
    if (sameSite && await canEdit()) return null;
    return Response.json({ error: 'Editing is not allowed here' }, { status: 403 });
}

/** Turns problems with the submitted data into a 400 response. */
export class InputError extends Error {}

export async function respond(work: () => Promise<unknown>): Promise<Response> {
    try {
        return Response.json(await work() ?? {});
    } catch (error) {
        if (error instanceof InputError) return Response.json({ error: error.message }, { status: 400 });
        console.error(error);
        return Response.json({ error: 'Something went wrong while saving' }, { status: 500 });
    }
}

/** Sends a change to the server and throws its error message when it is refused. */
export async function send<T>(method: string, url: string, body: object | Blob): Promise<T> {
    const response = await fetch(url, {
        method,
        body: body instanceof Blob ? body : JSON.stringify(body),
        headers: body instanceof Blob ? {} : { 'Content-Type': 'application/json' },
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error ?? `The server answered with ${response.status}`);
    return result;
}

export const deletePlaces = (slugs: string[]) => send('DELETE', '/api/places', { slugs });

// Generated from src/server/http.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** The text of the body, or null if it is longer than `limit` bytes; it stops reading at the limit. */
export async function readLimited(request: Request, limit: number): Promise<string | null> {
  const declared = Number(request.headers.get('Content-Length') ?? 0);
  if (declared > limit) return null;
  const reader = (
    request.body ?? new ReadableStream<Uint8Array>({ start: (c) => c.close() })
  ).getReader();
  const decoder = new TextDecoder();
  let text = '';
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}

const BEARER = /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/;

/** The JWT of an `Authorization: Bearer` header, or undefined. */
export const bearerJwt = (request: Request): string | undefined =>
  request.headers.get('Authorization')?.match(BEARER)?.[1];

export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * The answers of a function that only the web app may call from a browser. `extraHeaders` go on
 * every JSON answer, for the functions whose answers must not be cached.
 */
export function createResponder(allowedOrigin: string, extraHeaders: Record<string, string> = {}) {
  const headers = {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
  return {
    preflight: () => new Response(null, { status: 204, headers }),
    json: (status: number, body: unknown) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { ...headers, ...extraHeaders, 'Content-Type': 'application/json' },
      }),
  };
}

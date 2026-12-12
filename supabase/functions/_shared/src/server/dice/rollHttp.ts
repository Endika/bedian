// Generated from src/server/dice/rollHttp.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { RollError, RollReply } from './rollHandler.ts';

export type RollHttpDeps = {
  /** The id of the person a JWT belongs to, or null if it is not a valid session. */
  authenticate(jwt: string): Promise<string | null>;
  roll(userId: string, body: unknown): Promise<RollReply>;
  /** Called instead of `roll` when the body says `{ action: 'reveal' }`. */
  reveal(userId: string, body: unknown): Promise<RollReply>;
  /** The one web origin allowed to call the function from a browser. */
  allowedOrigin: string;
};

export const MAX_BODY_BYTES = 4096;

const STATUS: Record<
  RollError | 'unauthorized' | 'method_not_allowed' | 'payload_too_large',
  number
> = {
  invalid_request: 400,
  invalid_spec: 400,
  wrong_dice_count: 400,
  face_out_of_range: 400,
  physical_disabled: 403,
  unauthorized: 401,
  not_member: 403,
  forbidden: 403,
  method_not_allowed: 405,
  payload_too_large: 413,
  conflict: 409,
  campaign_full: 409,
  rate_limited: 429,
  unavailable: 500,
};

/** The text of the body, or null if it is longer than the limit; it stops reading at the limit. */
async function readLimited(request: Request): Promise<string | null> {
  const declared = Number(request.headers.get('Content-Length') ?? 0);
  if (declared > MAX_BODY_BYTES) return null;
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
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}

const BEARER = /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/;

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

const isReveal = (body: unknown): boolean =>
  body !== null && (body as { action?: unknown }).action === 'reveal';

/** Turns a request into a response. No error ever carries more than a short code. */
export function createRollHttpHandler(deps: RollHttpDeps) {
  const headers = {
    'Access-Control-Allow-Origin': deps.allowedOrigin,
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...headers, 'Content-Type': 'application/json' },
    });
  const fail = (error: keyof typeof STATUS) => json(STATUS[error], { error });

  return async (request: Request): Promise<Response> => {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') return fail('method_not_allowed');
    try {
      const jwt = request.headers.get('Authorization')?.match(BEARER)?.[1];
      const userId = jwt ? await deps.authenticate(jwt) : null;
      if (!userId) return fail('unauthorized');
      const text = await readLimited(request);
      if (text === null) return fail('payload_too_large');
      const body = parseJson(text);
      const reply = await (isReveal(body) ? deps.reveal(userId, body) : deps.roll(userId, body));
      return reply.ok ? json(200, reply.roll) : fail(reply.error);
    } catch {
      return fail('unavailable');
    }
  };
}

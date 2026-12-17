// Generated from src/server/gamelog/gameLogHttp.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { bearerJwt, createResponder, parseJson, readLimited } from '../http.ts';
import type { MessageError, MessageReply } from './messageHandler.ts';

export type GameLogHttpDeps = {
  /** The id of the person a JWT belongs to, or null if it is not a valid session. */
  authenticate(jwt: string): Promise<string | null>;
  say(userId: string, body: unknown): Promise<MessageReply>;
  /** The one web origin allowed to call the function from a browser. */
  allowedOrigin: string;
};

/** A message is at most 2 000 characters, which is under 8 KiB of UTF-8 with the rest of the body. */
export const MAX_BODY_BYTES = 12288;

const STATUS: Record<
  MessageError | 'unauthorized' | 'method_not_allowed' | 'payload_too_large',
  number
> = {
  invalid_request: 400,
  unauthorized: 401,
  not_member: 403,
  forbidden: 403,
  method_not_allowed: 405,
  payload_too_large: 413,
  campaign_full: 409,
  rate_limited: 429,
  daily_limit: 429,
  unavailable: 500,
};

/** Turns a request into a response. No error ever carries more than a short code. */
export function createGameLogHttpHandler(deps: GameLogHttpDeps) {
  const { preflight, json } = createResponder(deps.allowedOrigin);
  const fail = (error: keyof typeof STATUS) => json(STATUS[error], { error });

  return async (request: Request): Promise<Response> => {
    if (request.method === 'OPTIONS') return preflight();
    if (request.method !== 'POST') return fail('method_not_allowed');
    try {
      const jwt = bearerJwt(request);
      const userId = jwt ? await deps.authenticate(jwt) : null;
      if (!userId) return fail('unauthorized');
      const text = await readLimited(request, MAX_BODY_BYTES);
      if (text === null) return fail('payload_too_large');
      const reply = await deps.say(userId, parseJson(text));
      return reply.ok ? json(200, reply.event) : fail(reply.error);
    } catch {
      return fail('unavailable');
    }
  };
}

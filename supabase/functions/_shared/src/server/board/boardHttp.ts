// Generated from src/server/board/boardHttp.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { bearerJwt, createResponder, parseJson, readLimited } from '../http.ts';
import type { DoorError, DoorReply } from './doorHandler.ts';
import type { MoveError, MoveReply } from './moveHandler.ts';

export type BoardHttpDeps = {
  /** The id of the person a JWT belongs to, or null if it is not a valid session. */
  authenticate(jwt: string): Promise<string | null>;
  move(userId: string, body: unknown): Promise<MoveReply>;
  door(userId: string, body: unknown): Promise<DoorReply>;
  /** The one web origin allowed to call the function from a browser. */
  allowedOrigin: string;
};

export const MAX_BODY_BYTES = 8192;

const STATUS: Record<
  MoveError | DoorError | 'unauthorized' | 'method_not_allowed' | 'payload_too_large' | 'not_found',
  number
> = {
  invalid_request: 400,
  unauthorized: 401,
  not_your_token: 403,
  too_far_from_door: 403,
  board_not_found: 404,
  token_not_found: 404,
  not_found: 404,
  method_not_allowed: 405,
  stale_version: 409,
  payload_too_large: 413,
  move_refused: 422,
  move_blocked: 422,
  not_a_door: 422,
  door_locked: 422,
  unavailable: 500,
};

type Route = 'move' | 'door';

const routeOf = (request: Request): Route | null => {
  const last = new URL(request.url).pathname.split('/').filter(Boolean).at(-1);
  return last === 'move' || last === 'door' ? last : null;
};

/**
 * Turns a request to `board/move` or `board/door` into a response. An error carries a short code, and
 * a refused move also the rule it broke and the step: never a message, a table or a provider.
 */
export function createBoardHttpHandler(deps: BoardHttpDeps) {
  const { preflight, json } = createResponder(deps.allowedOrigin);
  const fail = (error: keyof typeof STATUS, extra: object = {}) =>
    json(STATUS[error], { error, ...extra });

  return async (request: Request): Promise<Response> => {
    if (request.method === 'OPTIONS') return preflight();
    if (request.method !== 'POST') return fail('method_not_allowed');
    const route = routeOf(request);
    if (!route) return fail('not_found');
    try {
      const jwt = bearerJwt(request);
      const userId = jwt ? await deps.authenticate(jwt) : null;
      if (!userId) return fail('unauthorized');
      const text = await readLimited(request, MAX_BODY_BYTES);
      if (text === null) return fail('payload_too_large');
      const body = parseJson(text);
      const reply =
        route === 'move' ? await deps.move(userId, body) : await deps.door(userId, body);
      if (reply.ok) {
        const { ok: _ok, ...answer } = reply;
        return json(200, answer);
      }
      return 'reason' in reply
        ? fail(reply.error, { reason: reply.reason, step: reply.step })
        : fail(reply.error);
    } catch {
      return fail('unavailable');
    }
  };
}

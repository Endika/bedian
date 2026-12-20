// Generated from src/server/combat/combatHttp.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { bearerJwt, createResponder, parseJson, readLimited } from '../http.ts';
import type { ActError } from './actContext.ts';
import type { ActReply } from './actHandler.ts';
import type { EndError, EndReply } from './endHandler.ts';
import type { EndTurnError, EndTurnReply } from './endTurnHandler.ts';
import type { HoldError, HoldReply } from './holdHandler.ts';
import type { StartError, StartReply } from './startHandler.ts';
import type { ViewError, ViewReply } from './viewHandler.ts';

export type CombatHttpDeps = {
  /** The id of the person a JWT belongs to, or null if it is not a valid session. */
  authenticate(jwt: string): Promise<string | null>;
  start(userId: string, body: unknown): Promise<StartReply>;
  act(userId: string, body: unknown): Promise<ActReply>;
  endTurn(userId: string, body: unknown): Promise<EndTurnReply>;
  end(userId: string, body: unknown): Promise<EndReply>;
  hold(userId: string, body: unknown): Promise<HoldReply>;
  view(userId: string, body: unknown): Promise<ViewReply>;
  /** The one web origin allowed to call the function from a browser. */
  allowedOrigin: string;
};

export const MAX_BODY_BYTES = 4096;

const STATUS: Record<
  | StartError
  | ActError
  | EndTurnError
  | EndError
  | HoldError
  | ViewError
  | 'unauthorized'
  | 'method_not_allowed'
  | 'payload_too_large'
  | 'not_found',
  number
> = {
  invalid_request: 400,
  unauthorized: 401,
  forbidden: 403,
  not_your_turn: 403,
  cannot_act: 409,
  nothing_left: 409,
  not_prone: 409,
  turn_moved: 409,
  unknown_attack: 422,
  target_not_found: 404,
  invalid_target: 422,
  out_of_range: 422,
  no_line_of_sight: 422,
  board_not_found: 404,
  campaign_not_found: 404,
  player_not_found: 404,
  token_not_found: 404,
  no_combat: 404,
  not_found: 404,
  method_not_allowed: 405,
  combat_running: 409,
  not_active_board: 409,
  conflict: 409,
  payload_too_large: 413,
  token_down: 422,
  no_foes: 422,
  too_many_groups: 422,
  rate_limited: 429,
  unavailable: 500,
};

const ROUTES = ['start', 'act', 'end-turn', 'end', 'hold', 'view'] as const;
type Route = (typeof ROUTES)[number];

const HANDLER_OF = {
  start: 'start',
  act: 'act',
  'end-turn': 'endTurn',
  end: 'end',
  hold: 'hold',
  view: 'view',
} as const satisfies Record<Route, keyof CombatHttpDeps>;

const routeOf = (request: Request): Route | null => {
  const last = new URL(request.url).pathname.split('/').filter(Boolean).at(-1);
  return ROUTES.find((route) => route === last) ?? null;
};

/**
 * Turns a request to `combat/start`, `combat/act`, `combat/end-turn`, `combat/end`, `combat/hold` or `combat/view` into a response. An error
 * carries a short code, never a message, a table or a provider.
 */
export function createCombatHttpHandler(deps: CombatHttpDeps) {
  const { preflight, json } = createResponder(deps.allowedOrigin);
  const fail = (error: keyof typeof STATUS) => json(STATUS[error], { error });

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
      const reply = await deps[HANDLER_OF[route]](userId, parseJson(text));
      if (!reply.ok) return fail(reply.error);
      const { ok: _ok, ...answer } = reply;
      return json(200, answer);
    } catch {
      return fail('unavailable');
    }
  };
}

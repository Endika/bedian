// Generated from src/server/endpoint.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { bearerJwt, createResponder, parseJson, readLimited } from './http.ts';

/** What each refusal is as an HTTP status, the same whichever function gives it. */
const STATUS_OF = {
  invalid_request: 400,
  invalid_spec: 400,
  wrong_dice_count: 400,
  face_out_of_range: 400,
  unauthorized: 401,
  not_your_token: 403,
  not_your_turn: 403,
  forbidden: 403,
  not_member: 403,
  physical_disabled: 403,
  too_far_from_door: 403,
  not_found: 404,
  board_not_found: 404,
  campaign_not_found: 404,
  map_not_found: 404,
  player_not_found: 404,
  target_not_found: 404,
  token_not_found: 404,
  zone_not_found: 404,
  no_combat: 404,
  method_not_allowed: 405,
  already_begun: 409,
  board_full: 409,
  campaign_full: 409,
  cannot_act: 409,
  cannot_spend: 409,
  character_on_board: 409,
  combat_running: 409,
  conflict: 409,
  day_moved: 409,
  human_gm: 409,
  in_combat: 409,
  map_too_crowded: 409,
  must_stand: 409,
  no_party: 409,
  no_room: 409,
  no_room_for_copies: 409,
  no_short_rest: 409,
  no_slot_needed: 409,
  no_slots_left: 409,
  spell_not_ready: 409,
  armor_blocks: 409,
  cast_by_ai: 409,
  combat_first: 409,
  nobody_to_gather: 409,
  not_active_board: 409,
  not_prone: 409,
  unknown_feature: 409,
  no_uses_left: 409,
  not_poisoned: 409,
  action_left: 409,
  at_full_health: 409,
  already_active: 409,
  not_uploaded: 409,
  nothing_left: 409,
  quota_exceeded: 409,
  someone_is_dying: 409,
  stale_version: 409,
  token_linked: 409,
  too_many_boards: 409,
  turn_moved: 409,
  would_die: 409,
  payload_too_large: 413,
  too_large: 413,
  unsupported_type: 415,
  cell_blocked: 422,
  cell_occupied: 422,
  character_not_cast: 422,
  door_locked: 422,
  invalid_target: 422,
  move_blocked: 422,
  move_refused: 422,
  no_foes: 422,
  no_line_of_sight: 422,
  nobody_to_rest: 422,
  not_a_door: 422,
  not_a_secret_door: 422,
  out_of_bounds: 422,
  out_of_range: 422,
  owner_not_player: 422,
  rejected: 422,
  token_down: 422,
  too_many_groups: 422,
  unknown_attack: 422,
  daily_limit: 429,
  out_of_budget: 429,
  rate_limited: 429,
  unavailable: 500,
  invalid_draft: 502,
  invalid_reply: 502,
  timeout: 504,
} as const satisfies Record<string, number>;

type Refusal = {
  ok: false;
  error: keyof typeof STATUS_OF;
  /** The rule a refused move broke, and the step that broke it. */
  reason?: string;
  step?: number;
  /** Which spend cap was met. */
  scope?: string;
};

export type RequestHandler = (userId: string, body: unknown) => Promise<{ ok: true } | Refusal>;

type Endpoint<Route extends string> = {
  /** The one web origin allowed to call the function from a browser. */
  allowedOrigin: string;
  /** The id of the person a JWT belongs to, or null if it is not a valid session. */
  authenticate(jwt: string): Promise<string | null>;
  maxBodyBytes: number;
  /** One handler for each last part of the path, or a single one whatever the path. */
  handlers: Readonly<Record<Route, RequestHandler>> | RequestHandler;
  /** Headers of every answer, for the functions whose answers must not be cached. */
  headers?: Record<string, string>;
  /** Told the route and the code of each fault of the server, never what was asked. The model tells its own. */
  onFault(code: string): void;
};

function handlerFor(
  handlers: Readonly<Record<string, RequestHandler>> | RequestHandler,
  request: Request,
): readonly [route: string, handle: RequestHandler] | null {
  if (typeof handlers === 'function') return ['request', handlers];
  const last = new URL(request.url).pathname.split('/').filter(Boolean).at(-1);
  return Object.entries(handlers).find(([route]) => route === last) ?? null;
}

/**
 * Turns the requests to a function into responses: who asks, what they send and the handler of the route. A refusal
 * carries its short code and, at most, what `Refusal` lists: never a message, a table or a provider.
 */
export function createEndpoint<Route extends string>(endpoint: Endpoint<Route>) {
  const { preflight, json } = createResponder(endpoint.allowedOrigin, endpoint.headers);
  const refuse = ({ error, reason, step, scope }: Omit<Refusal, 'ok'>) =>
    json(STATUS_OF[error], { error, reason, step, scope });

  return async (request: Request): Promise<Response> => {
    if (request.method === 'OPTIONS') return preflight();
    if (request.method !== 'POST') return refuse({ error: 'method_not_allowed' });
    const found = handlerFor(endpoint.handlers, request);
    if (!found) return refuse({ error: 'not_found' });
    const [route, handle] = found;
    try {
      const jwt = bearerJwt(request);
      const userId = jwt ? await endpoint.authenticate(jwt) : null;
      if (!userId) return refuse({ error: 'unauthorized' });
      const text = await readLimited(request, endpoint.maxBodyBytes);
      if (text === null) return refuse({ error: 'payload_too_large' });
      const reply = await handle(userId, parseJson(text));
      if (!reply.ok) {
        if (STATUS_OF[reply.error] === 500) endpoint.onFault(`${route}_${reply.error}`);
        return refuse(reply);
      }
      const { ok: _ok, ...answer } = reply;
      return json(200, answer);
    } catch (error) {
      endpoint.onFault(`${route}_threw: ${error instanceof Error ? error.name : typeof error}`);
      return refuse({ error: 'unavailable' });
    }
  };
}

/** A handler that answers with what `handle` keeps in `key`, and nothing around it. */
export const answerWith =
  <Key extends string>(
    key: Key,
    handle: (
      userId: string,
      body: unknown,
    ) => Promise<({ ok: true } & Record<Key, object>) | Refusal>,
  ): RequestHandler =>
  async (userId, body) => {
    const reply = await handle(userId, body);
    return reply.ok ? { ...reply[key], ok: true } : reply;
  };

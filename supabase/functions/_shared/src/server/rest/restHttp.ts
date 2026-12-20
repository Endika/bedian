// Generated from src/server/rest/restHttp.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { bearerJwt, createResponder, parseJson, readLimited } from '../http.ts';
import type { ApplyReply } from './restApply.ts';
import type { NeedsReply, SleepReply, SpendReply, ViewReply } from './restHandler.ts';
import type { PreviewReply } from './restPreview.ts';
import type { RestError } from './restTable.ts';

export type RestHttpDeps = {
  /** The id of the person a JWT belongs to, or null if it is not a valid session. */
  authenticate(jwt: string): Promise<string | null>;
  view(userId: string, body: unknown): Promise<ViewReply>;
  preview(userId: string, body: unknown): Promise<PreviewReply>;
  apply(userId: string, body: unknown): Promise<ApplyReply>;
  spend(userId: string, body: unknown): Promise<SpendReply>;
  needs(userId: string, body: unknown): Promise<NeedsReply>;
  sleep(userId: string, body: unknown): Promise<SleepReply>;
  /** The one web origin allowed to call the function from a browser. */
  allowedOrigin: string;
};

/** A hundred ids of characters and the rest of the body fit with room to spare. */
export const MAX_BODY_BYTES = 8192;

const STATUS: Record<
  RestError | 'unauthorized' | 'method_not_allowed' | 'payload_too_large' | 'not_found',
  number
> = {
  invalid_request: 400,
  unauthorized: 401,
  forbidden: 403,
  campaign_not_found: 404,
  not_found: 404,
  method_not_allowed: 405,
  combat_running: 409,
  day_moved: 409,
  conflict: 409,
  someone_is_dying: 409,
  would_die: 409,
  no_short_rest: 409,
  cannot_spend: 409,
  payload_too_large: 413,
  invalid_target: 422,
  nobody_to_rest: 422,
  rate_limited: 429,
  unavailable: 500,
};

const ROUTES = ['view', 'preview', 'apply', 'spend', 'needs', 'sleep'] as const;
type Route = (typeof ROUTES)[number];

const routeOf = (request: Request): Route | null => {
  const last = new URL(request.url).pathname.split('/').filter(Boolean).at(-1);
  return ROUTES.find((route) => route === last) ?? null;
};

/**
 * Turns a request to `rest/view`, `rest/preview`, `rest/apply`, `rest/spend`, `rest/needs` or `rest/sleep` into a response. An error carries a short code,
 * never a message, a table or a provider.
 */
export function createRestHttpHandler(deps: RestHttpDeps) {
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
      const reply = await deps[route](userId, parseJson(text));
      if (!reply.ok) return fail(reply.error);
      const { ok: _ok, ...answer } = reply;
      return json(200, answer);
    } catch {
      return fail('unavailable');
    }
  };
}

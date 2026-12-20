// Generated from src/server/ai/gmHttp.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { bearerJwt, createResponder, parseJson, readLimited } from '../http.ts';
import type { SummaryHandlerError, SummaryReply } from '../session/summaryHandler.ts';
import type { AdvanceError, AdvanceReply } from '../turn/advanceHandler.ts';
import type { OpenStoryError, OpenStoryReply } from '../turn/openStoryHandler.ts';
import type { CompanionDraftError, CompanionDraftReply } from './companionDraftHandler.ts';
import type { DossierError, DossierReply } from './dossierHandler.ts';
import type { GmTurnError, GmTurnReply } from './gmTurnHandler.ts';
import type { MapDraftError, MapDraftReply } from './mapDraftHandler.ts';
import type { ProposalError, ProposalReply } from './proposalHandler.ts';

export type GmHttpDeps = {
  /** The id of the person a JWT belongs to, or null if it is not a valid session. */
  authenticate(jwt: string): Promise<string | null>;
  turn(
    userId: string,
    body: unknown,
  ): Promise<
    | GmTurnReply
    | DossierReply
    | CompanionDraftReply
    | ProposalReply
    | MapDraftReply
    | AdvanceReply
    | OpenStoryReply
    | SummaryReply
  >;
  /** The one web origin allowed to call the function from a browser. */
  allowedOrigin: string;
};

/** Room for the corrected text of an approval: up to 40 paragraphs, though a model writes about 4 KB at most. */
export const MAX_BODY_BYTES = 16_384;

const STATUS: Record<
  | GmTurnError
  | DossierError
  | CompanionDraftError
  | ProposalError
  | MapDraftError
  | AdvanceError
  | OpenStoryError
  | SummaryHandlerError
  | 'unauthorized'
  | 'method_not_allowed'
  | 'payload_too_large',
  number
> = {
  invalid_request: 400,
  unauthorized: 401,
  not_found: 404,
  human_gm: 409,
  already_begun: 409,
  method_not_allowed: 405,
  payload_too_large: 413,
  out_of_budget: 429,
  unavailable: 500,
  invalid_reply: 502,
  invalid_draft: 502,
  timeout: 504,
};

/**
 * Turns a request to `gm` into a response. An error carries a short code, and for the spend cap
 * which cap it was: never a message, a provider or anything the model wrote.
 */
export function createGmHttpHandler(deps: GmHttpDeps) {
  const { preflight, json } = createResponder(deps.allowedOrigin, { 'Cache-Control': 'no-store' });
  const fail = (error: keyof typeof STATUS, extra: object = {}) =>
    json(STATUS[error], { error, ...extra });

  return async (request: Request): Promise<Response> => {
    if (request.method === 'OPTIONS') return preflight();
    if (request.method !== 'POST') return fail('method_not_allowed');
    try {
      const jwt = bearerJwt(request);
      const userId = jwt ? await deps.authenticate(jwt) : null;
      if (!userId) return fail('unauthorized');
      const text = await readLimited(request, MAX_BODY_BYTES);
      if (text === null) return fail('payload_too_large');
      const reply = await deps.turn(userId, parseJson(text));
      // Stryker disable next-line ConditionalExpression,BlockStatement: equivalent, a good reply sent down the error path still answers 200 with the same body, as its status and its error are undefined and JSON drops them
      if (reply.ok) {
        const { ok: _ok, ...answer } = reply;
        return json(200, answer);
      }
      const { ok: _ok, error, ...extra } = reply;
      return fail(error, extra);
    } catch {
      return fail('unavailable');
    }
  };
}

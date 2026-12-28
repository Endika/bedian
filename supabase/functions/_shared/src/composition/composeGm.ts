// Generated from src/composition/composeGm.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { ALLOWANCE_ACTION } from '../domain/ai/allowance.ts';
import { DRAFT_TOWN_ACTION } from '../domain/ambient/Town.ts';
import { DRAFT_MAP_ACTION } from '../domain/board/plan/mapRequest.ts';
import { COMPANION_ACTION } from '../domain/campaign/companion/companionRequest.ts';
import { DRAFT_ACTION } from '../domain/campaign/dossier/draftRequest.ts';
import { APPROVE_ACTION } from '../domain/campaign/proposal/proposalRequest.ts';
import { SUMMARISE_ACTION } from '../domain/campaign/sessionRequest.ts';
import { ADVANCE_ACTION, OPEN_STORY_ACTION } from '../domain/campaign/turn/turnRequest.ts';
import { isObject } from '../domain/shared/schema.ts';
import { createServerSpentReader } from '../infrastructure/supabase/serverAiLedger.ts';
import { createAllowanceHandler } from '../server/ai/allowanceHandler.ts';
import { DEFAULT_LIMITS } from '../server/ai/budget.ts';
import { MAX_BODY_BYTES } from '../server/ai/gmHttp.ts';
import { DEFAULT_TURN_LIMITS } from '../server/ai/gmTurnHandler.ts';
import { createAuthenticator } from '../server/auth.ts';
import { createEndpoint, type RequestHandler } from '../server/endpoint.ts';
import { composeSpend } from './aiSpend.ts';
import type { GmCompositionDeps } from './GmCompositionDeps.ts';
import { composePlay } from './gmPlay.ts';
import { composeWriting } from './gmWriting.ts';

/** The `gm` function and the local bridge differ only in the model, the reserver and who holds the clients. */
export function composeGm(deps: GmCompositionDeps): (request: Request) => Promise<Response> {
  const spend = composeSpend(deps);
  const { turn, advance, openStory, approveProposal } = composePlay(deps, spend);
  const { dossierDraft, companionDraft, mapDraft, townDraft, summary } = composeWriting(
    deps,
    spend,
  );
  const actions = new Map<unknown, RequestHandler>([
    [DRAFT_ACTION, dossierDraft],
    [DRAFT_MAP_ACTION, mapDraft],
    [DRAFT_TOWN_ACTION, townDraft],
    [COMPANION_ACTION, companionDraft],
    [APPROVE_ACTION, approveProposal],
    [ADVANCE_ACTION, advance],
    [OPEN_STORY_ACTION, openStory],
    [SUMMARISE_ACTION, summary],
    [
      ALLOWANCE_ACTION,
      createAllowanceHandler({
        spent: createServerSpentReader(deps.admin),
        budget: DEFAULT_LIMITS,
        clock: spend.clock,
        turnMicrousd: DEFAULT_TURN_LIMITS.estimateMicrousd,
      }),
    ],
  ]);
  return createEndpoint({
    allowedOrigin: deps.allowedOrigin,
    maxBodyBytes: MAX_BODY_BYTES,
    headers: { 'Cache-Control': 'no-store' },
    onFault: spend.log,
    authenticate: (jwt) => createAuthenticator(deps.authApiFor(jwt))(jwt),
    handlers: (userId, body) => {
      const act = (isObject(body) && actions.get(body.action)) || turn;
      return act(userId, body);
    },
  });
}

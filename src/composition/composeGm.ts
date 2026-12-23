import { DRAFT_TOWN_ACTION } from '../domain/ambient/Town';
import { DRAFT_MAP_ACTION } from '../domain/board/plan/mapRequest';
import { COMPANION_ACTION } from '../domain/campaign/companion/companionRequest';
import { DRAFT_ACTION } from '../domain/campaign/dossier/draftRequest';
import { APPROVE_ACTION } from '../domain/campaign/proposal/proposalRequest';
import { SUMMARISE_ACTION } from '../domain/campaign/sessionRequest';
import { ADVANCE_ACTION, OPEN_STORY_ACTION } from '../domain/campaign/turn/turnRequest';
import { isObject } from '../domain/shared/schema';
import { MAX_BODY_BYTES } from '../server/ai/gmHttp';
import { createAuthenticator } from '../server/auth';
import { createEndpoint, type RequestHandler } from '../server/endpoint';
import { composeSpend } from './aiSpend';
import type { GmCompositionDeps } from './GmCompositionDeps';
import { composePlay } from './gmPlay';
import { composeWriting } from './gmWriting';

/**
 * The game master's turn, wired the same way wherever it is served: the `gm` function and the local
 * bridge differ only in the model, the reserver and who holds the clients.
 */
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

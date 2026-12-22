// Generated from src/server/ai/dossierHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { CampaignRoles } from '../board/ports.ts';
import { parseDossierBody } from './dossierBody.ts';
import type {
  CampaignTables,
  CreatureSource,
  DraftAnswer,
  DraftInput,
  TextModelPort,
} from './dossierPorts.ts';
import { createMeteredModel, type MeteredModelDeps } from './meteredModel.ts';

/**
 * A dossier is written in at most two calls (the second only after a draft that did not pass), each
 * of at most 3 000 tokens, a draft is asked to be about 2 000, and about 5 000 tokens are read: 0.06
 * USD, estimated at 0.1. A call gives up after 70 s, so two of them stay under the 150 s that an Edge
 * Function may take.
 */
export const DRAFT_MAX_OUTPUT_TOKENS = 3_000;
export const DRAFT_CALL_TIMEOUT_MS = 70_000;
export const DRAFT_ESTIMATE_MICROUSD = 100_000;
/** To complete a dossier the model also reads it, up to about 8 000 tokens more: 0.03 USD in each call. */
export const COMPLETION_ESTIMATE_MICROUSD = 150_000;

export type DossierReply = DraftAnswer | { ok: false; error: 'invalid_request' | 'not_found' };
export type DossierError = Extract<DossierReply, { ok: false }>['error'];

export type DossierHandlerDeps = Omit<MeteredModelDeps, 'estimateMicrousd'> & {
  roles: CampaignRoles;
  creatures: CreatureSource;
  /** What each campaign is played with: its rule profile and its table settings. */
  tables: CampaignTables;
  /** Writes a dossier, or completes the one it is given, and checks it; the application layer's own. */
  draft(model: TextModelPort, input: DraftInput): Promise<DraftAnswer>;
};

/**
 * The draft of a dossier, or what one lacks. Only a game master of the campaign may ask for it: anyone else gets
 * `not_found`. The calls to the model are counted under the same caps as the game master's turns.
 */
export function createDossierHandler(deps: DossierHandlerDeps) {
  return async (userId: string, body: unknown): Promise<DossierReply> => {
    const request = parseDossierBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    if ((await deps.roles.roleOf(request.campaignId, userId)) !== 'gm') {
      return { ok: false, error: 'not_found' };
    }
    const table = await deps.tables.load(request.campaignId);
    if (table === null) return { ok: false, error: 'not_found' };
    const creatures = await deps.creatures.load(table.profileId);
    if (creatures === null) return { ok: false, error: 'invalid_request' };
    const model = createMeteredModel(
      {
        ...deps,
        estimateMicrousd: request.dossier ? COMPLETION_ESTIMATE_MICROUSD : DRAFT_ESTIMATE_MICROUSD,
      },
      { userId, campaignId: request.campaignId },
    );
    return deps.draft(model, {
      request: request.request,
      tableSettings: table.tableSettings,
      players: request.players,
      creatures,
      ...(request.dossier && { dossier: request.dossier }),
    });
  };
}

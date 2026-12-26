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

/** 0.06 USD, estimated at 0.1; two 70 s timeouts fit in an Edge Function's 150 s. */
export const DRAFT_MAX_OUTPUT_TOKENS = 3_000;
export const DRAFT_CALL_TIMEOUT_MS = 70_000;
export const DRAFT_ESTIMATE_MICROUSD = 100_000;
/** Completing also reads the dossier, up to about 8 000 tokens more: 0.03 USD per call. */
export const COMPLETION_ESTIMATE_MICROUSD = 150_000;

export type DossierReply = DraftAnswer | { ok: false; error: 'invalid_request' | 'not_found' };

export type DossierHandlerDeps = Omit<MeteredModelDeps, 'estimateMicrousd'> & {
  roles: CampaignRoles;
  creatures: CreatureSource;
  tables: CampaignTables;
  draft(model: TextModelPort, input: DraftInput): Promise<DraftAnswer>;
};

/** Anyone but a game master gets `not_found`; model calls count under the same caps as GM turns. */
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

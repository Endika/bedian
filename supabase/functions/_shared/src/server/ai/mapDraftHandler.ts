// Generated from src/server/ai/mapDraftHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { CampaignRoles } from '../board/ports.ts';
import type { CampaignTables, TextModelPort } from './dossierPorts.ts';
import { parseMapDraftBody } from './mapDraftBody.ts';
import type { ArrivalPort, MapDraftAnswer, MapDraftInput } from './mapDraftPorts.ts';
import { createMeteredModel, type MeteredModelDeps } from './meteredModel.ts';

/** At most two calls of the dossier model: 0.053 USD, estimated at 0.06. */
export const MAP_ESTIMATE_MICROUSD = 60_000;

export type MapDraftReply = MapDraftAnswer | { ok: false; error: 'invalid_request' | 'not_found' };

export type MapDraftHandlerDeps = Omit<MeteredModelDeps, 'estimateMicrousd'> & {
  roles: CampaignRoles;
  tables: CampaignTables;
  arrivals: ArrivalPort;
  draft(model: TextModelPort, input: MapDraftInput): Promise<MapDraftAnswer>;
};

/** Non game masters get `not_found`; calls count under the GM's spend caps. */
export function createMapDraftHandler(deps: MapDraftHandlerDeps) {
  return async (userId: string, body: unknown): Promise<MapDraftReply> => {
    const request = parseMapDraftBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    if ((await deps.roles.roleOf(request.campaignId, userId)) !== 'gm') {
      return { ok: false, error: 'not_found' };
    }
    const table = await deps.tables.load(request.campaignId);
    if (table === null) return { ok: false, error: 'not_found' };
    const model = createMeteredModel(
      { ...deps, estimateMicrousd: MAP_ESTIMATE_MICROUSD },
      { userId, campaignId: request.campaignId },
    );
    return deps.draft(model, {
      request: request.request,
      tableSettings: table.tableSettings,
      secrets: request.secrets,
      arriveBy: request.arriving ? await deps.arrivals.sideFor(request.campaignId) : null,
    });
  };
}

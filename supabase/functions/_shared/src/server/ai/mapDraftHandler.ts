// Generated from src/server/ai/mapDraftHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { CampaignRoles } from '../board/ports.ts';
import type { CampaignTables, TextModelPort } from './dossierPorts.ts';
import { parseMapDraftBody } from './mapDraftBody.ts';
import type { ArrivalPort, MapDraftAnswer, MapDraftInput } from './mapDraftPorts.ts';
import { createMeteredModel, type MeteredModelDeps } from './meteredModel.ts';

/**
 * A map is described in at most two calls (the second only after a plan that did not pass) with the
 * model of the dossier, which writes at most 3 000 tokens and gives up after 70 s: a plan with its
 * furniture is about 1 000 tokens, and about 3 800 are read, so 0.053 USD, estimated at 0.06.
 */
export const MAP_ESTIMATE_MICROUSD = 60_000;

export type MapDraftReply = MapDraftAnswer | { ok: false; error: 'invalid_request' | 'not_found' };

export type MapDraftHandlerDeps = Omit<MeteredModelDeps, 'estimateMicrousd'> & {
  roles: CampaignRoles;
  tables: CampaignTables;
  arrivals: ArrivalPort;
  /** Describes and draws the map with the model it is given; the application layer's `draftMap`. */
  draft(model: TextModelPort, input: MapDraftInput): Promise<MapDraftAnswer>;
};

/**
 * The draft of a map. Only a game master of the campaign may ask for it: anyone else gets
 * `not_found`. The calls to the model are reserved under the same caps as the game master's turns.
 */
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

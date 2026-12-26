// Generated from src/server/ai/companionDraftHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { CampaignRoles } from '../board/ports.ts';
import { parseCompanionDraftBody } from './companionDraftBody.ts';
import type {
  CompanionDraftAnswer,
  CompanionDraftInput,
  CompanionProfiles,
  StoryCast,
} from './companionDraftPorts.ts';
import type { CampaignTables, TextModelPort } from './dossierPorts.ts';
import { createMeteredModel, type MeteredModelDeps } from './meteredModel.ts';

/** At most two model calls: about 0.03 USD, estimated at 0.05. */
export const COMPANION_ESTIMATE_MICROUSD = 50_000;

export type CompanionDraftReply =
  CompanionDraftAnswer | { ok: false; error: 'invalid_request' | 'not_found' };

export type CompanionDraftHandlerDeps = Omit<MeteredModelDeps, 'estimateMicrousd'> & {
  roles: CampaignRoles;
  tables: CampaignTables;
  profiles: CompanionProfiles;
  cast: StoryCast;
  draft(model: TextModelPort, input: CompanionDraftInput): Promise<CompanionDraftAnswer>;
};

/** Non game masters get `not_found`; calls count under the GM's spend caps. */
export function createCompanionDraftHandler(deps: CompanionDraftHandlerDeps) {
  return async (userId: string, body: unknown): Promise<CompanionDraftReply> => {
    const request = parseCompanionDraftBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    if ((await deps.roles.roleOf(request.campaignId, userId)) !== 'gm') {
      return { ok: false, error: 'not_found' };
    }
    const table = await deps.tables.load(request.campaignId);
    if (table === null) return { ok: false, error: 'not_found' };
    const profile = await deps.profiles.load(table.profileId);
    if (profile === null) return { ok: false, error: 'invalid_request' };
    const model = createMeteredModel(
      { ...deps, estimateMicrousd: COMPANION_ESTIMATE_MICROUSD },
      { userId, campaignId: request.campaignId },
    );
    return deps.draft(model, {
      concept: request.concept,
      level: request.level,
      tableSettings: table.tableSettings,
      profile,
      taken: await deps.cast.names(request.campaignId),
    });
  };
}

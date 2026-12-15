// Generated from src/server/ai/companionDraftHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { CampaignRoles } from '../board/ports.ts';
import { parseCompanionDraftBody } from './companionDraftBody.ts';
import type {
  CompanionDraftAnswer,
  CompanionDraftInput,
  CompanionProfiles,
} from './companionDraftPorts.ts';
import type { CampaignTables, TextModelPort } from './dossierPorts.ts';
import { createMeteredModel, type MeteredModelDeps } from './meteredModel.ts';

/**
 * A companion is written in at most two calls (the second only after a draft that did not pass) with
 * the model of the dossier, which writes at most 3 000 tokens and gives up after 70 s: the JSON of a
 * build is about 600 tokens, and about 4 000 are read, so 0.03 USD, estimated at 0.05.
 */
export const COMPANION_ESTIMATE_MICROUSD = 50_000;

export type CompanionDraftReply =
  | CompanionDraftAnswer
  | { ok: false; error: 'invalid_request' | 'not_found' };
export type CompanionDraftError = Extract<CompanionDraftReply, { ok: false }>['error'];

export type CompanionDraftHandlerDeps = Omit<MeteredModelDeps, 'estimateMicrousd'> & {
  roles: CampaignRoles;
  tables: CampaignTables;
  profiles: CompanionProfiles;
  /** Writes and checks the companion with the model it is given; the application layer's `draftCompanion`. */
  draft(model: TextModelPort, input: CompanionDraftInput): Promise<CompanionDraftAnswer>;
};

/**
 * The draft of a companion. Only a game master of the campaign may ask for it: anyone else gets
 * `not_found`. The calls to the model are reserved under the same caps as the game master's turns.
 */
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
    });
  };
}

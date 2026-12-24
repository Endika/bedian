// Generated from src/server/ai/townDraftHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import {
  castNames,
  MAX_TOWN_REQUEST_LENGTH,
  MAX_TOWNSFOLK,
  type Town,
  type Townsperson,
  townsfolk,
} from '../../domain/ambient/Town.ts';
import type { TableSettings } from '../../domain/campaign/tableSettings.ts';
import { fields, optional, reader, whole } from '../../domain/shared/schema.ts';
import type { CampaignRoles } from '../board/ports.ts';
import { uuid, written } from '../body.ts';
import type { BudgetScope, CampaignTables, TextModelPort } from './dossierPorts.ts';
import type { AiErrorCode } from './gmPorts.ts';
import { createMeteredModel, type MeteredModelDeps } from './meteredModel.ts';

/**
 * The people of a place are written in at most two calls (the second only after an answer that did not pass) with the
 * model of the dossier: twelve people and their talks are about 2 000 tokens, and about 2 000 are read, so 0.036 USD a
 * call, estimated at 0.04.
 */
export const TOWN_ESTIMATE_MICROUSD = 40_000;

const parseTownDraftBody = reader(
  fields({
    campaignId: uuid,
    request: written(MAX_TOWN_REQUEST_LENGTH),
    count: whole(1, MAX_TOWNSFOLK),
    people: townsfolk,
    // The screen of a version before this one sends none.
    cast: optional(castNames, []),
  }),
);

export type TownDraftInput = {
  request: string;
  count: number;
  people: readonly Townsperson[];
  cast: readonly string[];
  tableSettings: TableSettings;
};

export type TownDraftAnswer =
  | { ok: true; town: Town }
  | { ok: false; error: 'invalid_draft' | AiErrorCode; scope?: BudgetScope };

export type TownDraftReply =
  TownDraftAnswer | { ok: false; error: 'invalid_request' | 'not_found' };

export type TownDraftHandlerDeps = Omit<MeteredModelDeps, 'estimateMicrousd'> & {
  roles: CampaignRoles;
  tables: CampaignTables;
  /** Writes the people with the model it is given; the application layer's `draftTown`. */
  draft(model: TextModelPort, input: TownDraftInput): Promise<TownDraftAnswer>;
};

/**
 * The draft of the people of a place. Only a game master of the campaign may ask for it: anyone else gets
 * `not_found`. The calls to the model are reserved under the same caps as the game master's turns.
 */
export function createTownDraftHandler(deps: TownDraftHandlerDeps) {
  return async (userId: string, body: unknown): Promise<TownDraftReply> => {
    const asked = parseTownDraftBody(body);
    if (!asked) return { ok: false, error: 'invalid_request' };
    const { campaignId, ...request } = asked;
    if ((await deps.roles.roleOf(campaignId, userId)) !== 'gm') {
      return { ok: false, error: 'not_found' };
    }
    const table = await deps.tables.load(campaignId);
    if (table === null) return { ok: false, error: 'not_found' };
    const model = createMeteredModel(
      { ...deps, estimateMicrousd: TOWN_ESTIMATE_MICROUSD },
      { userId, campaignId },
    );
    return deps.draft(model, { ...request, tableSettings: table.tableSettings });
  };
}

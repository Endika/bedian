import {
  castNames,
  MAX_TOWN_REQUEST_LENGTH,
  MAX_TOWNSFOLK,
  type Town,
  type Townsperson,
  townsfolk,
} from '../../domain/ambient/Town';
import type { TableSettings } from '../../domain/campaign/tableSettings';
import { fields, optional, reader, whole } from '../../domain/shared/schema';
import type { CampaignRoles } from '../board/ports';
import { uuid, written } from '../body';
import type { BudgetScope, CampaignTables, TextModelPort } from './dossierPorts';
import type { AiErrorCode } from './gmPorts';
import { createMeteredModel, type MeteredModelDeps } from './meteredModel';

/** At most two calls of the dossier model: 0.036 USD a call, estimated at 0.04. */
export const TOWN_ESTIMATE_MICROUSD = 40_000;

const parseTownDraftBody = reader(
  fields({
    campaignId: uuid,
    request: written(MAX_TOWN_REQUEST_LENGTH),
    count: whole(1, MAX_TOWNSFOLK),
    people: townsfolk,
    // Older versions of the app send none.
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
  draft(model: TextModelPort, input: TownDraftInput): Promise<TownDraftAnswer>;
};

/** Non game masters get `not_found`; calls count under the GM's spend caps. */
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

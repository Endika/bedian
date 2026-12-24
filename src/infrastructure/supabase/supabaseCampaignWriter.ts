import { mapFromJson } from '../../application/board/generated/mapJson';
import type {
  CampaignWriter,
  WriterError,
  WriterResult,
} from '../../application/campaign/dossier/CampaignWriter';
import { DRAFT_TOWN_ACTION, parseTown } from '../../domain/ambient/Town';
import { DRAFT_MAP_ACTION } from '../../domain/board/plan/mapRequest';
import { DRAFT_ACTION } from '../../domain/campaign/dossier/draftRequest';
import { compactDossier, parseDossier } from '../../domain/campaign/dossier/parseDossier';
import { codesOf, mapFunctionFailure } from './functionErrors';
import type { SupabaseGmApi } from './supabaseGm';

const CODES = codesOf<Exclude<WriterError, 'not_configured'>>({
  invalid_request: true,
  not_found: true,
  out_of_budget: true,
  unavailable: true,
  invalid_reply: true,
  timeout: true,
  invalid_draft: true,
  bridge_down: true,
});

/** Asks the `gm` function and reads its answer; an answer that does not read is `unknown`. */
async function ask<T>(
  api: SupabaseGmApi,
  body: object,
  read: (data: unknown) => T | null,
): Promise<WriterResult<T>> {
  try {
    const { data, error } = await api.functions.invoke('gm', { body });
    if (error) return { ok: false, ...(await mapFunctionFailure(error, CODES)) };
    const value = read(data);
    return value === null ? { ok: false, error: 'unknown' } : { ok: true, value };
  } catch (error) {
    return { ok: false, ...(await mapFunctionFailure(error, CODES)) };
  }
}

const field = (data: unknown, name: string): unknown =>
  (data as Record<string, unknown> | null)?.[name];

/** The dossier of a campaign is drafted by the `gm` function, under its `draft-dossier` action, a map under its `draft-map` one and the people of a place under `draft-town`. */
export function createSupabaseCampaignWriter(api: SupabaseGmApi): CampaignWriter {
  return {
    draft: ({ campaignId, request, players, dossier }) =>
      ask(
        api,
        {
          action: DRAFT_ACTION,
          campaignId,
          request,
          players,
          ...(dossier && { dossier: compactDossier(dossier) }),
        },
        (data) => {
          const parsed = parseDossier(field(data, 'dossier'));
          return parsed.ok ? parsed.dossier : null;
        },
      ),
    draftMap: ({ campaignId, request, secrets, arriving }) =>
      ask(
        api,
        {
          action: DRAFT_MAP_ACTION,
          campaignId,
          request,
          ...(secrets ? { secrets } : {}),
          ...(arriving ? { arriving } : {}),
        },
        (data) => mapFromJson(field(data, 'map')),
      ),
    draftTown: (request) =>
      ask(api, { action: DRAFT_TOWN_ACTION, ...request }, (data) => parseTown(field(data, 'town'))),
  };
}

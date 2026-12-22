import { mapFromJson } from '../../application/board/generated/mapJson';
import type {
  CampaignWriter,
  WriterError,
  WriterResult,
} from '../../application/campaign/dossier/CampaignWriter';
import { DRAFT_MAP_ACTION } from '../../domain/board/plan/mapRequest';
import { DRAFT_ACTION } from '../../domain/campaign/dossier/draftRequest';
import { compactDossier, parseDossier } from '../../domain/campaign/dossier/parseDossier';
import { mapFunctionFailure } from './functionErrors';
import type { SupabaseGmApi } from './supabaseGm';

const CODES = [
  'invalid_request',
  'not_found',
  'out_of_budget',
  'unavailable',
  'invalid_reply',
  'timeout',
  'invalid_draft',
  'bridge_down',
] as const satisfies readonly WriterError[];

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

/** The dossier of a campaign is drafted by the `gm` function, under its `draft-dossier` action, and a map under its `draft-map` one. */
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
    draftMap: ({ campaignId, request, secrets }) =>
      ask(
        api,
        { action: DRAFT_MAP_ACTION, campaignId, request, ...(secrets ? { secrets } : {}) },
        (data) => mapFromJson(field(data, 'map')),
      ),
  };
}

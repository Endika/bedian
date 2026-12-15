import type {
  CampaignWriter,
  WriterError,
} from '../../application/campaign/dossier/CampaignWriter';
import { DRAFT_ACTION } from '../../domain/campaign/dossier/draftRequest';
import { parseDossier } from '../../domain/campaign/dossier/parseDossier';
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
] as const satisfies readonly WriterError[];

/** The dossier of a campaign is drafted by the `gm` function, under its `draft-dossier` action. */
export function createSupabaseCampaignWriter(api: SupabaseGmApi): CampaignWriter {
  return {
    async draft({ campaignId, request, players }) {
      const body = { action: DRAFT_ACTION, campaignId, request, players };
      try {
        const { data, error } = await api.functions.invoke('gm', { body });
        if (error) return { ok: false, ...(await mapFunctionFailure(error, CODES)) };
        const parsed = parseDossier((data as { dossier?: unknown } | null)?.dossier);
        return parsed.ok ? { ok: true, value: parsed.dossier } : { ok: false, error: 'unknown' };
      } catch (error) {
        return { ok: false, ...(await mapFunctionFailure(error, CODES)) };
      }
    },
  };
}

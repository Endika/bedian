import type { SeatError } from '../../application/campaign/CampaignSeats';
import type { CompanionWriter } from '../../application/campaign/companion/CompanionWriter';
import { companionFromJson } from '../../application/campaign/companion/companionJson';
import type { WriterError } from '../../application/campaign/dossier/CampaignWriter';
import { toValidColumns } from '../../application/character/characterDto';
import { COMPANION_ACTION } from '../../domain/campaign/companion/companionRequest';
import { attempt, failure, mapSeatError } from './errors';
import { mapFunctionFailure } from './functionErrors';
import type { SupabaseGmApi } from './supabaseGm';

type Reply<T> = PromiseLike<{ data: T | null; error: unknown }>;

export type SupabaseCompanionApi = SupabaseGmApi & {
  rpc(
    fn: 'add_ai_companion',
    args: { p_campaign: string; p_character: string; p_schema_version: number; p_data: unknown },
  ): Reply<string>;
};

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

const INVALID = { ok: false, error: 'invalid' } as const satisfies { ok: false; error: SeatError };

/** Companions are drafted by the `gm` function, under its `draft-companion` action, and saved by a function of the database. */
export function createSupabaseCompanionWriter(api: SupabaseCompanionApi): CompanionWriter {
  return {
    async draft({ campaignId, concept, level }) {
      const body = { action: COMPANION_ACTION, campaignId, concept, level };
      try {
        const { data, error } = await api.functions.invoke('gm', { body });
        if (error) return { ok: false, ...(await mapFunctionFailure(error, CODES)) };
        const companion = companionFromJson((data as { companion?: unknown } | null)?.companion);
        return companion ? { ok: true, value: companion } : { ok: false, error: 'unknown' };
      } catch (error) {
        return { ok: false, ...(await mapFunctionFailure(error, CODES)) };
      }
    },

    async save(campaignId, { character }) {
      const columns = toValidColumns(character);
      if (columns === null) return INVALID;
      return attempt(async () => {
        const { data, error } = await api.rpc('add_ai_companion', {
          p_campaign: campaignId,
          p_character: columns.id,
          p_schema_version: columns.schemaVersion,
          p_data: columns.data,
        });
        if (error) return failure(error, mapSeatError);
        return typeof data === 'string' && data !== ''
          ? { ok: true, value: { seatId: data, characterId: columns.id } }
          : failure(null, mapSeatError);
      }, mapSeatError);
    },
  };
}

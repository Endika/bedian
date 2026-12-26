import type {
  CastError,
  RestError,
  RestGateway,
  RestResult,
} from '../../application/rest/RestGateway';
import {
  dayFromJson,
  hitDiceFromJson,
  needsModeFromJson,
  previewFromJson,
  sleepSavesFromJson,
  spentFromJson,
} from '../../application/rest/restAnswers';
import type { RestRoute } from '../../application/shared/functionRoutes';
import { codesOf, mapFunctionError } from './functionErrors';

type Reply<T> = PromiseLike<{ data: T | null; error: unknown }>;

export type SupabaseRestApi = {
  functions: { invoke(name: `rest/${RestRoute}`, options: { body: object }): Reply<unknown> };
};

const REST_CODES = {
  invalid_request: true,
  campaign_not_found: true,
  forbidden: true,
  combat_running: true,
  invalid_target: true,
  nobody_to_rest: true,
  someone_is_dying: true,
  would_die: true,
  no_short_rest: true,
  cannot_spend: true,
  day_moved: true,
  conflict: true,
  rate_limited: true,
  unavailable: true,
} as const;
const CODES = codesOf<RestError>(REST_CODES);

const CAST_CODES = codesOf<CastError>({
  ...REST_CODES,
  cast_by_ai: true,
  spell_not_ready: true,
  no_slot_needed: true,
  no_slots_left: true,
  armor_blocks: true,
});

const UNKNOWN = { ok: false, error: 'unknown' } as const;

/** The days, the rests and the hit dice of a table over the `rest` function. */
export function createSupabaseRest(api: SupabaseRestApi): RestGateway {
  async function ask<T, E extends string>(
    name: `rest/${RestRoute}`,
    body: object,
    read: (raw: unknown) => T | null,
    codes: readonly E[],
  ): Promise<{ ok: true; value: T } | { ok: false; error: E | 'network' | 'unknown' }> {
    try {
      const { data, error } = await api.functions.invoke(name, { body });
      if (error) return { ok: false, error: await mapFunctionError(error, codes) };
      const value = read(data);
      return value === null ? UNKNOWN : { ok: true, value };
    } catch (error) {
      return { ok: false, error: await mapFunctionError(error, codes) };
    }
  }
  const call = <T>(
    name: `rest/${RestRoute}`,
    body: object,
    read: (raw: unknown) => T | null,
  ): Promise<RestResult<T>> => ask(name, body, read, CODES);

  return {
    day: (campaignId) => call('rest/view', { campaignId }, dayFromJson),
    preview: (campaignId, characterIds, conditions, { kind, days }) =>
      call(
        'rest/preview',
        { campaignId, characterIds, kind, days, ...conditions },
        previewFromJson,
      ),
    setNeeds: (campaignId, mode) => call('rest/needs', { campaignId, mode }, needsModeFromJson),
    setSleepSaves: (campaignId, on) => call('rest/sleep', { campaignId, on }, sleepSavesFromJson),
    apply: ({
      campaignId,
      requestKey,
      day,
      characterIds,
      kind,
      days,
      interrupted,
      conditions,
      confirmDeaths,
    }) =>
      call(
        'rest/apply',
        {
          campaignId,
          requestKey,
          day,
          characterIds,
          kind,
          days,
          interrupted,
          confirmDeaths,
          ...conditions,
        },
        dayFromJson,
      ),
    hitDice: async (campaignId, characterId) => {
      const read = await call('rest/view', { campaignId, characterId }, hitDiceFromJson);
      return read.ok ? { ok: true, value: read.value.short } : read;
    },
    spend: ({ campaignId, characterId, requestKey, sides }) =>
      call('rest/spend', { campaignId, characterId, requestKey, sides }, spentFromJson),
    cast: async (request) => {
      const done = await ask('rest/cast', request, (answer) => answer, CAST_CODES);
      return done.ok ? { ok: true } : done;
    },
  };
}

import type { RestError, RestGateway, RestResult } from '../../application/rest/RestGateway';
import {
  dayFromJson,
  hitDiceFromJson,
  needsModeFromJson,
  previewFromJson,
  sleepSavesFromJson,
  spentFromJson,
} from '../../application/rest/restAnswers';
import { mapFunctionError } from './functionErrors';

type Reply<T> = PromiseLike<{ data: T | null; error: unknown }>;

type RestFunction =
  | 'rest/view'
  | 'rest/preview'
  | 'rest/apply'
  | 'rest/spend'
  | 'rest/needs'
  | 'rest/sleep';

export type SupabaseRestApi = {
  functions: { invoke(name: RestFunction, options: { body: object }): Reply<unknown> };
};

const CODES = [
  'invalid_request',
  'campaign_not_found',
  'forbidden',
  'combat_running',
  'invalid_target',
  'nobody_to_rest',
  'someone_is_dying',
  'would_die',
  'no_short_rest',
  'cannot_spend',
  'day_moved',
  'conflict',
  'rate_limited',
  'unavailable',
] as const satisfies readonly RestError[];

const UNKNOWN = { ok: false, error: 'unknown' } as const;

/** The days, the rests and the hit dice of a table over the `rest` function. */
export function createSupabaseRest(api: SupabaseRestApi): RestGateway {
  async function call<T>(
    name: RestFunction,
    body: object,
    read: (raw: unknown) => T | null,
  ): Promise<RestResult<T>> {
    try {
      const { data, error } = await api.functions.invoke(name, { body });
      if (error) return { ok: false, error: await mapFunctionError(error, CODES) };
      const value = read(data);
      return value === null ? UNKNOWN : { ok: true, value };
    } catch (error) {
      return { ok: false, error: await mapFunctionError(error, CODES) };
    }
  }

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
  };
}

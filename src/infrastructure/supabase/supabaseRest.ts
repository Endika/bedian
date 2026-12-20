import type { RestError, RestGateway, RestResult } from '../../application/rest/RestGateway';
import { dayFromJson, previewFromJson } from '../../application/rest/restAnswers';
import { mapFunctionError } from './functionErrors';

type Reply<T> = PromiseLike<{ data: T | null; error: unknown }>;

type RestFunction = 'rest/view' | 'rest/preview' | 'rest/apply';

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
  'day_moved',
  'conflict',
  'rate_limited',
  'unavailable',
] as const satisfies readonly RestError[];

const UNKNOWN = { ok: false, error: 'unknown' } as const;

/** The days and the long rests of a table over the `rest` function. */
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
    preview: (campaignId, characterIds) =>
      call('rest/preview', { campaignId, characterIds }, previewFromJson),
    apply: ({ campaignId, requestKey, day, characterIds }) =>
      call('rest/apply', { campaignId, requestKey, day, characterIds }, dayFromJson),
  };
}

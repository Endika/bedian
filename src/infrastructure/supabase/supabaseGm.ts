import type { GmError, GmGateway } from '../../application/ai/GmGateway';
import { gmAnswerFromJson } from '../../application/ai/gmAnswers';
import { mapFunctionError } from './functionErrors';

type Reply<T> = PromiseLike<{ data: T | null; error: unknown }>;

export type SupabaseGmApi = {
  functions: { invoke(name: 'gm', options: { body: object }): Reply<unknown> };
};

const CODES = [
  'invalid_request',
  'not_found',
  'human_gm',
  'out_of_budget',
  'unavailable',
  'invalid_reply',
  'timeout',
] as const satisfies readonly GmError[];

export function createSupabaseGm(api: SupabaseGmApi): GmGateway {
  return {
    async takeTurn({ campaignId, boardId, input }) {
      const body = input === undefined ? { campaignId, boardId } : { campaignId, boardId, input };
      try {
        const { data, error } = await api.functions.invoke('gm', { body });
        if (error) return { ok: false, error: await mapFunctionError(error, CODES) };
        const value = gmAnswerFromJson(data);
        return value ? { ok: true, value } : { ok: false, error: 'unknown' };
      } catch (error) {
        return { ok: false, error: await mapFunctionError(error, CODES) };
      }
    },
  };
}

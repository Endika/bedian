import type { GmError, GmGateway, GmResult, GmTurnAnswer } from '../../application/ai/GmGateway';
import { gmAnswerFromJson } from '../../application/ai/gmAnswers';
import { COMPANION_TURN_ACTION } from '../../domain/campaign/companion/companionRequest';
import { mapFunctionFailure } from './functionErrors';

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
  'bridge_down',
] as const satisfies readonly GmError[];

export function createSupabaseGm(api: SupabaseGmApi): GmGateway {
  async function ask(body: object): Promise<GmResult<GmTurnAnswer>> {
    try {
      const { data, error } = await api.functions.invoke('gm', { body });
      if (error) return { ok: false, ...(await mapFunctionFailure(error, CODES)) };
      const value = gmAnswerFromJson(data);
      return value ? { ok: true, value } : { ok: false, error: 'unknown' };
    } catch (error) {
      return { ok: false, ...(await mapFunctionFailure(error, CODES)) };
    }
  }

  return {
    takeTurn: ({ campaignId, boardId, input }) =>
      ask(input === undefined ? { campaignId, boardId } : { campaignId, boardId, input }),
    takeCompanionTurn: ({ campaignId, boardId, companionId, input }) =>
      ask({
        action: COMPANION_TURN_ACTION,
        campaignId,
        boardId,
        companionId,
        ...(input === undefined ? {} : { input }),
      }),
  };
}

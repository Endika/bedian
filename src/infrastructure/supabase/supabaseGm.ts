import type { GmError, GmGateway, GmResult, StoryOpened } from '../../application/ai/GmGateway';
import { gmAnswerFromJson } from '../../application/ai/gmAnswers';
import { OPEN_STORY_ACTION } from '../../domain/campaign/turn/turnRequest';
import { integer, isObject, Mismatch, type Parser, readOrNull } from '../../domain/shared/schema';
import { codesOf, mapFunctionFailure } from './functionErrors';

type Reply<T> = PromiseLike<{ data: T | null; error: unknown }>;

export type SupabaseGmApi = {
  functions: { invoke(name: 'gm', options: { body: object }): Reply<unknown> };
};

const CODES = codesOf<Exclude<GmError, 'not_configured'>>({
  invalid_request: true,
  not_found: true,
  human_gm: true,
  already_begun: true,
  out_of_budget: true,
  unavailable: true,
  invalid_reply: true,
  timeout: true,
  bridge_down: true,
});

const opened: Parser<StoryOpened> = (value) => {
  if (!isObject(value)) throw new Mismatch();
  return { narrated: integer(value.narrated) };
};

export function createSupabaseGm(api: SupabaseGmApi): GmGateway {
  async function ask<T>(body: object, read: (data: unknown) => T | null): Promise<GmResult<T>> {
    try {
      const { data, error } = await api.functions.invoke('gm', { body });
      if (error) return { ok: false, ...(await mapFunctionFailure(error, CODES)) };
      const value = read(data);
      return value ? { ok: true, value } : { ok: false, error: 'unknown' };
    } catch (error) {
      return { ok: false, ...(await mapFunctionFailure(error, CODES)) };
    }
  }

  return {
    takeTurn: ({ campaignId, boardId, input }) =>
      ask(
        input === undefined ? { campaignId, boardId } : { campaignId, boardId, input },
        gmAnswerFromJson,
      ),
    openStory: (campaignId) =>
      ask({ action: OPEN_STORY_ACTION, campaignId }, (data) => readOrNull(opened, data)),
    tellArrival: (campaignId, request) =>
      ask({ action: OPEN_STORY_ACTION, campaignId, arrival: request }, (data) =>
        readOrNull(opened, data),
      ),
  };
}

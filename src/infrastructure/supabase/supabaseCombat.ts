import type {
  CombatError,
  CombatGateway,
  CombatResult,
} from '../../application/combat/CombatGateway';
import {
  actedFromJson,
  endedFromJson,
  heldFromJson,
  standingFromJson,
  startedFromJson,
  viewFromJson,
} from '../../application/combat/combatAnswers';
import { mapFunctionError } from './functionErrors';

type Reply<T> = PromiseLike<{ data: T | null; error: unknown }>;

type CombatFunction =
  | 'combat/view'
  | 'combat/start'
  | 'combat/act'
  | 'combat/end-turn'
  | 'combat/end'
  | 'combat/hold';

export type SupabaseCombatApi = {
  functions: { invoke(name: CombatFunction, options: { body: object }): Reply<unknown> };
};

const CODES = [
  'invalid_request',
  'campaign_not_found',
  'forbidden',
  'player_not_found',
  'not_your_turn',
  'board_not_found',
  'token_not_found',
  'no_combat',
  'combat_running',
  'not_active_board',
  'conflict',
  'cannot_act',
  'unknown_attack',
  'target_not_found',
  'invalid_target',
  'out_of_range',
  'no_line_of_sight',
  'nothing_left',
  'not_prone',
  'turn_moved',
  'token_down',
  'no_foes',
  'too_many_groups',
  'rate_limited',
  'unavailable',
] as const satisfies readonly CombatError[];

const UNKNOWN = { ok: false, error: 'unknown' } as const;

/** The combat of a table over the `combat` function. */
export function createSupabaseCombat(api: SupabaseCombatApi): CombatGateway {
  async function call<T>(
    name: CombatFunction,
    body: object,
    read: (raw: unknown) => T | null,
  ): Promise<CombatResult<T>> {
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
    async view(campaignId, viewer) {
      const answer = await call('combat/view', { campaignId, viewer }, viewFromJson);
      return answer.ok ? { ok: true, value: answer.value.combat } : answer;
    },
    start: ({ campaignId, requestKey, tokenIds, surprised }) =>
      call('combat/start', { campaignId, requestKey, tokenIds, surprised }, startedFromJson),
    endTurn: ({ campaignId, requestKey, round, position }) =>
      call('combat/end-turn', { campaignId, requestKey, round, position }, standingFromJson),
    act: ({ campaignId, requestKey, tokenId, act }) =>
      call('combat/act', { campaignId, requestKey, tokenId, act }, actedFromJson),
    end: (campaignId) => call('combat/end', { campaignId }, endedFromJson),
    holdReaction: ({ campaignId, tokenId, hold }) =>
      call('combat/hold', { campaignId, tokenId, hold }, heldFromJson),
  };
}

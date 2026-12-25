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
import type { CombatRoute } from '../../application/shared/functionRoutes';
import { codesOf, mapFunctionError } from './functionErrors';

type Reply<T> = PromiseLike<{ data: T | null; error: unknown }>;

export type SupabaseCombatApi = {
  functions: { invoke(name: `combat/${CombatRoute}`, options: { body: object }): Reply<unknown> };
};

const CODES = codesOf<CombatError>({
  invalid_request: true,
  campaign_not_found: true,
  forbidden: true,
  player_not_found: true,
  not_your_turn: true,
  board_not_found: true,
  token_not_found: true,
  no_combat: true,
  combat_running: true,
  not_active_board: true,
  conflict: true,
  cannot_act: true,
  unknown_attack: true,
  target_not_found: true,
  invalid_target: true,
  out_of_range: true,
  no_line_of_sight: true,
  nothing_left: true,
  not_prone: true,
  unknown_feature: true,
  no_uses_left: true,
  action_left: true,
  already_active: true,
  not_poisoned: true,
  at_full_health: true,
  turn_moved: true,
  token_down: true,
  no_foes: true,
  too_many_groups: true,
  rate_limited: true,
  unavailable: true,
});

const UNKNOWN = { ok: false, error: 'unknown' } as const;

/** The combat of a table over the `combat` function. */
export function createSupabaseCombat(api: SupabaseCombatApi): CombatGateway {
  async function call<T>(
    name: `combat/${CombatRoute}`,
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

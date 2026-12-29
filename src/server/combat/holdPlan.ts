import { isShownToPlayers } from '../../domain/board/BoardToken';
import { CHASM_DICE, CHASM_FEET, isOverChasm } from '../../domain/board/chasm';
import { distanceFeet } from '../../domain/board/distance';
import { SIZE_CATEGORIES } from '../../domain/board/GridMap';
import { canFight } from '../../domain/board/vitalStatus';
import type { ActionAct } from './actBody';
import type { ActContext, PlanReply } from './actContext';
import { effectLines } from './combatLog';
import { leftOf, spentOn } from './economy';
import type { FeatureResult } from './featureUse';
import { GRAPPLED } from './lostHold';
import type { Fighter } from './ports';
import { pushAway } from './pushAway';
import { clearLine } from './reach';
import { easiestSave, resolveFall, resolveSaves, type SaveResult } from './saveResolution';

const HOLDS = {
  grapple: { name: 'Agarre', conditionId: GRAPPLED },
  'knock-down': { name: 'Derribo', conditionId: 'prone' },
  push: { name: 'Empujón', conditionId: null },
} as const;
export type HoldId = keyof typeof HOLDS;

export const isHold = (action: ActionAct['action']): action is HoldId => action in HOLDS;

const BARE_HANDS = 'unarmed-strike';
const BASE_DC = 8;

/** In place of one attack: the target saves with whatever it does best, and is at most one size bigger. */
export async function planHold(
  ctx: ActContext,
  holdId: HoldId,
  targetId: string | undefined,
): Promise<PlanReply<FeatureResult>> {
  const { state, member, policy, role, actor } = ctx;
  const { board, combat } = state;
  const { token, row } = member;
  const target = board.tokens.find(({ id }) => id === targetId);
  if (!target || (role === 'player' && !isShownToPlayers(target))) {
    return { ok: false, error: 'target_not_found' };
  }
  if (target.id === token.id || target.copyOf !== null || !canFight(target)) {
    return { ok: false, error: 'invalid_target' };
  }
  const { name, conditionId } = HOLDS[holdId];
  if (target.conditions.some((one) => one === conditionId))
    return { ok: false, error: 'already_active' };
  if (SIZE_CATEGORIES.indexOf(target.category) > SIZE_CATEGORIES.indexOf(token.category) + 1) {
    return { ok: false, error: 'too_big' };
  }

  const fighters = await ctx.fighters.of(board, [token, target]);
  const mine = fighters.get(token.id) as Fighter;
  const hands = mine.attacks?.find(({ id }) => id === BARE_HANDS);
  if (!hands) return { ok: false, error: 'unknown_attack' };
  const allowance = policy.allowance(
    { speedFeet: token.speedFeet, attacksPerAction: mine.attacksPerAction },
    { conditions: token.conditions, exhaustion: token.exhaustion, dodging: row.dodging },
  );
  const left = leftOf('action', row, allowance);
  if (left !== 'ok') return { ok: false, error: left };
  if (distanceFeet(board.map, token, target) > (hands.reachFeet as number)) {
    return { ok: false, error: 'out_of_range' };
  }
  if (!clearLine(board.map, token, target)) return { ok: false, error: 'no_line_of_sight' };

  const dodging = combat.combatants.find((one) => one.tokenId === target.id)?.dodging ?? false;
  const says = { what: 'action', actionId: holdId } as const;
  const said = await effectLines(actor, says, token, null, ctx.nextId);
  const resolved = await resolveSaves(ctx, fighters, {
    save: {
      name,
      abilityId: easiestSave(
        policy,
        { token: target, fighter: fighters.get(target.id) as Fighter, dodging },
        ['str', 'dex'],
        conditionId,
      ),
      dc: BASE_DC + hands.bonus,
      damage: [],
      // Stryker disable next-line BooleanLiteral: equivalent, there is no damage to halve
      halfOnSuccess: false,
      conditionId,
    },
    source: token,
    targets: [target],
    dodging: () => dodging,
  });
  if (!resolved.ok) return resolved;
  const { tokens, sheets, events, saves } = resolved;
  const works = (saves[0] as SaveResult).outcome === 'failure';
  const to = works && holdId === 'push' ? pushAway(board.map, board.tokens, token, target) : null;
  const falls =
    to && isOverChasm(board.map, { ...target, ...to }) && !isOverChasm(board.map, target);
  const fall = falls
    ? await resolveFall(ctx, target, fighters.get(target.id) as Fighter, CHASM_DICE)
    : null;
  if (fall && !fall.ok) return fall;
  return {
    ok: true,
    plan: {
      tokens: to ? [{ ...fall?.tokens[0], id: target.id, to }] : tokens,
      sheets: [...sheets, ...(fall?.sheets ?? [])],
      spent: [spentOn('action', token.id)],
      events: [...said, ...events, ...(fall?.events ?? [])],
      result: {
        saves,
        works,
        ...(works && holdId === 'push' && { moved: to !== null }),
        ...(fall && { fall: { feet: CHASM_FEET, ...(fall.saves[0] as SaveResult) } }),
      },
    },
  };
}

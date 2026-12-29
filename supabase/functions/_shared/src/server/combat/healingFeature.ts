// Generated from src/server/combat/healingFeature.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type BoardToken, isShownToPlayers } from '../../domain/board/BoardToken.ts';
import { statusOf } from '../../domain/board/vitalStatus.ts';
import {
  type ClassFeatureId,
  HEALING_FEATURES,
  type HealingFeatureId,
} from '../../domain/character/ClassFeatures.ts';
import { effectLines } from './combatLog.ts';
import type { CombatRollFailure } from './combatRoller.ts';
import type { Own } from './featureUse.ts';
import { healed } from './healing.ts';
import type { MendContext } from './mending.ts';
import type { CombatEvent, SheetChange, TokenChange } from './ports.ts';

export const isHealingFeature = (id: unknown): id is HealingFeatureId =>
  (HEALING_FEATURES as readonly unknown[]).includes(id);

/** `uses` of its counter, when that depends. */
export type FeatureDone = {
  change?: TokenChange;
  sheet?: SheetChange | null;
  uses?: number;
  events: CombatEvent[];
};

type Healed = FeatureDone & { change: TokenChange };

type HealingReply =
  | { ok: true; done: Healed }
  | { ok: false; error: 'at_full_health' | 'not_poisoned' | CombatRollFailure };

const POISONED = 'poisoned';

export const isTouchable = (token: BoardToken): boolean =>
  token.copyOf === null && token.hpCurrent !== null && statusOf(token) !== 'dead';

async function mend(ctx: MendContext, target: BoardToken, amount: number): Promise<Healed> {
  const { change, sheet, gained } = healed(ctx.policy, target, amount);
  const effect = { what: 'heal', amount: gained } as const;
  return { change, sheet, events: await effectLines(ctx.actor, effect, target, null, ctx.nextId) };
}

async function curePoison(ctx: MendContext, target: BoardToken): Promise<HealingReply> {
  const { id, conditions } = target;
  if (!conditions.includes(POISONED)) return { ok: false, error: 'not_poisoned' };
  const effect = { what: 'condition_off', conditionId: POISONED } as const;
  return {
    ok: true,
    done: {
      change: { id, conditions: conditions.filter((one) => one !== POISONED) },
      events: await effectLines(ctx.actor, effect, target, null, ctx.nextId),
    },
  };
}

/** All that the target lacks when no `amount` is given, as far as the `pool` goes. */
export async function healWith(
  ctx: MendContext,
  { id, healing }: Pick<Own, 'healing'> & { id: HealingFeatureId },
  target: BoardToken,
  { amount, pool }: { amount: number | undefined; pool: number },
): Promise<HealingReply> {
  if (id === 'cure-poison') return curePoison(ctx, target);
  const lacks = (target.hpMax as number) - (target.hpCurrent as number);
  if (lacks <= 0) return { ok: false, error: 'at_full_health' };
  if (id === 'lay-on-hands') {
    const points = Math.min(amount ?? lacks, lacks, pool);
    return { ok: true, done: { ...(await mend(ctx, target, points)), uses: points } };
  }
  const rolled = await ctx.roll({
    spec: healing as string,
    purpose: 'Tomar aliento',
    visibility: isShownToPlayers(target) ? 'public' : 'gm',
  });
  if (!rolled.ok) return rolled;
  return { ok: true, done: await mend(ctx, target, rolled.roll.total) };
}

export const touchesNobody = (id: ClassFeatureId): boolean => id === 'second-wind';

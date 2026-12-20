// Generated from src/server/combat/effectPlan.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import { canFight, statusOf } from '../../domain/board/vitalStatus.ts';
import { isPlainDamage } from '../../domain/dice/plainDamage.ts';
import type { CombatPolicy } from '../../domain/mechanics/CombatPolicy.ts';
import type { AbilityId } from '../../domain/rules/RuleProfile.ts';
import type { LoadedBoard } from '../board/ports.ts';
import type { EventActor } from '../gamelog/ports.ts';
import { isSlug } from './actBody.ts';
import type { Plan } from './actContext.ts';
import { checkLines, effectLines, groupSees } from './combatLog.ts';
import type { CombatRoll, CombatRollFailure } from './combatRoller.ts';
import { hurt } from './damage.ts';
import type { Fighters, TokenChange } from './ports.ts';
import { resolveSaves, type SaveResult } from './saveResolution.ts';
import { isDying, vitalOf } from './standing.ts';

/** What the game master does to a creature, in a combat or out of one. */
export type EffectRequest =
  | { kind: 'damage'; tokenId: string; amount: number; damageTypeId: string | null }
  | { kind: 'heal'; tokenId: string; amount: number }
  | { kind: 'condition'; tokenId: string; conditionId: string; on: boolean }
  | { kind: 'stabilize'; tokenId: string }
  | { kind: 'check'; tokenId: string; dice: string; reason: string; secret: boolean }
  | ({ kind: 'save'; tokenId: string } & SaveEffect);

/** A saving throw that nobody causes: what it is called, what it asks for, and what a failure does. */
export type SaveEffect = {
  label: string;
  abilityId: AbilityId;
  dc: number;
  /** The notation of the damage a failure does, or null when it does none. */
  damage: string | null;
  damageTypeId: string | null;
  halfOnSuccess: boolean;
  conditionId: string | null;
};

export type EffectError =
  | 'token_not_found'
  | 'invalid_target'
  | 'no_hit_points'
  | 'already_dead'
  | 'at_full_health'
  | 'unknown_condition'
  | 'no_change'
  | 'not_dying'
  | 'invalid_damage_type'
  | 'dice_too_long'
  | 'invalid_save'
  | CombatRollFailure;

export type EffectResult = Readonly<Record<string, string | number | boolean | null>>;

export type EffectPlanReply =
  | { ok: true; plan: Plan<EffectResult> }
  | { ok: false; error: EffectError };

/** What an effect is worked out with: the board as it is now, the rules, and the means to roll and to name the lines. */
export type EffectContext = {
  actor: EventActor;
  policy: CombatPolicy;
  board: LoadedBoard;
  fighters: Fighters;
  /** The conditions a token may carry, in the order they are kept, or null for a profile that has none. */
  conditions: readonly string[] | null;
  roll(request: {
    spec: string;
    purpose: string;
    visibility: 'public' | 'gm';
  }): Promise<{ ok: true; roll: CombatRoll } | { ok: false; error: CombatRollFailure }>;
  nextId(): Promise<string>;
};

/** The longest notation a line of the record holds. */
const MAX_SPEC = 64;

const done = (
  plan: Pick<Plan<EffectResult>, 'tokens' | 'sheets' | 'events' | 'result'>,
): EffectPlanReply => ({ ok: true, plan: { ...plan, spent: [] } });

const refuse = (error: EffectError): EffectPlanReply => ({ ok: false, error });

/** The token that counts hit points and may be hurt or healed, or why it cannot be. */
function livingTarget(token: BoardToken): EffectError | null {
  if (token.copyOf !== null) return 'invalid_target';
  if (token.hpCurrent === null || token.hpMax === null) return 'no_hit_points';
  return statusOf(token) === 'dead' ? 'already_dead' : null;
}

async function damage(
  ctx: EffectContext,
  token: BoardToken,
  amount: number,
  damageTypeId: string | null,
): Promise<EffectPlanReply> {
  if (damageTypeId !== null && !isSlug(damageTypeId)) return refuse('invalid_damage_type');
  const theirs = (await ctx.fighters.of(ctx.board.profileId, [token])).get(token.id);
  const harm = hurt(ctx.policy, token, amount, {
    crit: false,
    temporaryHitPoints: theirs?.temporaryHitPoints ?? 0,
  });
  const events = await effectLines(
    ctx.actor,
    { what: 'damage', amount, damageTypeId },
    token,
    null,
    ctx.nextId,
  );
  if (harm.fell) {
    events.push(...(await effectLines(ctx.actor, { what: harm.fell }, token, null, ctx.nextId)));
  }
  if (harm.fainted) {
    events.push(
      ...(await effectLines(
        ctx.actor,
        { what: 'condition_on', conditionId: 'unconscious' },
        token,
        null,
        ctx.nextId,
      )),
    );
  }
  return done({
    tokens: [harm.token],
    sheets: harm.sheet ? [harm.sheet] : [],
    events,
    result: {
      hitPoints: harm.token.hpCurrent as number,
      ...(harm.fell ? { fell: harm.fell } : {}),
    },
  });
}

async function heal(
  ctx: EffectContext,
  token: BoardToken,
  amount: number,
): Promise<EffectPlanReply> {
  const before = vitalOf(token);
  const after = ctx.policy.onHeal(before, amount, token.hpMax as number);
  const gained = after.hitPoints - before.hitPoints;
  if (gained <= 0) return refuse('at_full_health');
  const revived = before.status !== 'up' && token.characterId !== null;
  const change: TokenChange = {
    id: token.id,
    hpCurrent: after.hitPoints,
    ...(revived
      ? {
          deathSuccesses: 0,
          deathFailures: 0,
          stable: false,
          conditions: token.conditions.filter((id) => id !== 'unconscious'),
        }
      : {}),
  };
  return done({
    tokens: [change],
    sheets:
      token.characterId === null
        ? []
        : [{ characterId: token.characterId, current: after.hitPoints }],
    events: await effectLines(ctx.actor, { what: 'heal', amount: gained }, token, null, ctx.nextId),
    result: { hitPoints: after.hitPoints },
  });
}

async function condition(
  ctx: EffectContext,
  token: BoardToken,
  conditionId: string,
  on: boolean,
): Promise<EffectPlanReply> {
  const known = ctx.conditions;
  if (!known?.includes(conditionId)) return refuse('unknown_condition');
  if (token.conditions.includes(conditionId) === on) return refuse('no_change');
  const conditions = known.filter((id) =>
    id === conditionId ? on : token.conditions.includes(id),
  );
  return done({
    tokens: [{ id: token.id, conditions }],
    sheets: [],
    events: await effectLines(
      ctx.actor,
      { what: on ? 'condition_on' : 'condition_off', conditionId },
      token,
      null,
      ctx.nextId,
    ),
    result: { conditionId, on },
  });
}

async function stabilize(ctx: EffectContext, token: BoardToken): Promise<EffectPlanReply> {
  if (!isDying(token)) return refuse('not_dying');
  return done({
    tokens: [{ id: token.id, stable: true, deathSuccesses: 0, deathFailures: 0 }],
    sheets: [],
    events: await effectLines(ctx.actor, { what: 'stable' }, token, null, ctx.nextId),
    result: {},
  });
}

async function check(
  ctx: EffectContext,
  token: BoardToken,
  { dice, reason, secret }: { dice: string; reason: string; secret: boolean },
): Promise<EffectPlanReply> {
  if ([...dice].length > MAX_SPEC) return refuse('dice_too_long');
  const seen = !secret && groupSees([token]);
  const rolled = await ctx.roll({
    spec: dice,
    purpose: seen && token.cover === null ? reason : 'Tirada',
    visibility: seen ? 'public' : 'gm',
  });
  if (!rolled.ok) return refuse(rolled.error);
  const { roll } = rolled;
  return done({
    tokens: [],
    sheets: [],
    events: await checkLines(ctx.actor, { roll, label: reason, secret }, token, ctx.nextId),
    result: { total: roll.total, natural: roll.natural },
  });
}

async function save(
  ctx: EffectContext,
  token: BoardToken,
  request: SaveEffect,
): Promise<EffectPlanReply> {
  const { label, abilityId, dc, damage, damageTypeId, halfOnSuccess, conditionId } = request;
  if (token.copyOf !== null || !canFight(token)) return refuse('invalid_target');
  if (damage !== null && (!isPlainDamage(damage) || !isSlug(damageTypeId))) {
    return refuse('invalid_save');
  }
  if (conditionId !== null && !ctx.conditions?.includes(conditionId)) {
    return refuse('unknown_condition');
  }
  const fighters = await ctx.fighters.of(ctx.board.profileId, [token]);
  const resolved = await resolveSaves(ctx, fighters, {
    save: {
      name: label,
      abilityId,
      dc,
      damage: damage === null ? [] : [{ dice: damage, damageTypeId: damageTypeId as string }],
      halfOnSuccess,
      conditionId,
    },
    source: null,
    targets: [token],
    dodging: () => false,
  });
  if (!resolved.ok) return refuse(resolved.error);
  if (resolved.events.length === 0) return refuse('no_change');
  const saved = resolved.saves[0] as SaveResult;
  return done({
    tokens: resolved.tokens,
    sheets: resolved.sheets,
    events: resolved.events,
    result: {
      outcome: saved.outcome,
      total: saved.total,
      natural: saved.natural,
      ...(saved.damage === undefined ? {} : { damage: saved.damage }),
      ...(saved.fell ? { fell: saved.fell } : {}),
    },
  });
}

/**
 * What the game master does to a creature, worked out and ready to be written once; nothing is written here. Damage
 * and healing are the amounts the game master gives, already counted (defences are not applied again), and follow the
 * rules of the profile: temporary hit points, falling, dying, being revived. A condition is switched on or off, one that
 * already is as asked is refused, and so is a creature that cannot be hurt, healed or stabilised.
 */
export async function planEffect(
  ctx: EffectContext,
  request: EffectRequest,
): Promise<EffectPlanReply> {
  const token = ctx.board.tokens.find(({ id }) => id === request.tokenId);
  if (!token) return refuse('token_not_found');
  switch (request.kind) {
    case 'damage':
    case 'heal': {
      const unfit = livingTarget(token);
      if (unfit) return refuse(unfit);
      return request.kind === 'damage'
        ? damage(ctx, token, request.amount, request.damageTypeId)
        : heal(ctx, token, request.amount);
    }
    case 'condition':
      return condition(ctx, token, request.conditionId, request.on);
    case 'stabilize':
      return stabilize(ctx, token);
    case 'check':
      return check(ctx, token, request);
    case 'save':
      return save(ctx, token, request);
  }
}

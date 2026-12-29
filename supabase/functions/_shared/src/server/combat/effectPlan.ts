// Generated from src/server/combat/effectPlan.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { areaCells, cellCode } from '../../domain/board/areaCells.ts';
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import { footprintCells } from '../../domain/board/footprint.ts';
import { canFight, statusOf } from '../../domain/board/vitalStatus.ts';
import type { HealingFeatureId } from '../../domain/character/ClassFeatures.ts';
import { isPlainDamage } from '../../domain/dice/plainDamage.ts';
import type { CombatPolicy } from '../../domain/mechanics/CombatPolicy.ts';
import type { AbilityId } from '../../domain/rules/RuleProfile.ts';
import type { LoadedBoard } from '../board/ports.ts';
import type { EventActor } from '../gamelog/ports.ts';
import { isSlug } from './actBody.ts';
import type { Plan } from './actContext.ts';
import { canHeal } from './castTargets.ts';
import { areaLines, checkLines, effectLines, fallLines, groupSees } from './combatLog.ts';
import type { CombatRollFailure, RollDice } from './combatRoller.ts';
import { hurt } from './damage.ts';
import { sheetsOf } from './featureUse.ts';
import { healed } from './healing.ts';
import { healWith, isTouchable, touchesNobody } from './healingFeature.ts';
import { castLines, mend, slotSpent } from './mending.ts';
import type { CastError, Casters, Fighter, Fighters } from './ports.ts';
import { clearLine, unsheltered } from './reach.ts';
import { resolveSaves, type SaveResult } from './saveResolution.ts';
import { isDying, isUp } from './standing.ts';

export type EffectRequest =
  | { kind: 'damage'; tokenId: string; amount: number; damageTypeId: string | null }
  | { kind: 'heal'; tokenId: string; amount: number }
  | { kind: 'condition'; tokenId: string; conditionId: string; on: boolean }
  | { kind: 'stabilize'; tokenId: string }
  | { kind: 'check'; tokenId: string; dice: string; reason: string; secret: boolean }
  | ({ kind: 'save'; tokenId: string } & SaveEffect)
  /** Only one that heals: nobody is harmed with no combat on. */
  | {
      kind: 'cast';
      tokenId: string;
      spellId: string;
      level?: number;
      targetIds: readonly string[];
    }
  /** On itself when nobody is named. */
  | {
      kind: 'feature';
      tokenId: string;
      featureId: HealingFeatureId;
      targetId?: string;
      amount?: number;
    };

/** Nobody causes it. */
export type SaveEffect = {
  label: string;
  abilityId: AbilityId;
  dc: number;
  /** Null when a failure does none. */
  damage: string | null;
  damageTypeId: string | null;
  halfOnSuccess: boolean;
  conditionId: string | null;
  /** A sphere from that cell: it catches everybody that no wall shelters, and the token wherever it is. */
  burst?: Burst;
};

export type Burst = { x: number; y: number; feet: number };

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
  | 'target_not_found'
  | 'cannot_act'
  | 'unknown_feature'
  | 'no_uses_left'
  | 'not_poisoned'
  | 'invalid_request'
  | CastError
  | CombatRollFailure;

export type EffectResult = Readonly<Record<string, string | number | boolean | null>>;

export type EffectPlanReply =
  { ok: true; plan: Plan<EffectResult> } | { ok: false; error: EffectError };

export type EffectContext = {
  actor: EventActor;
  policy: CombatPolicy;
  board: LoadedBoard;
  fighters: Fighters;
  casters: Casters;
  /** In the order they are kept; null for a profile with none. */
  conditions: readonly string[] | null;
  roll: RollDice;
  /** By `cellCode` number. */
  seenNow(): ReadonlySet<number>;
  nextId(): Promise<string>;
};

/** The longest a record line holds. */
const MAX_SPEC = 64;

const done = (
  plan: Pick<Plan<EffectResult>, 'tokens' | 'sheets' | 'events' | 'result'>,
): EffectPlanReply => ({ ok: true, plan: { ...plan, spent: [] } });

const refuse = (error: EffectError): EffectPlanReply => ({ ok: false, error });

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
  const fighters = await ctx.fighters.of(ctx.board, [token]);
  const { temporaryHitPoints = 0, endures }: Partial<Fighter> = fighters.get(token.id) ?? {};
  const harm = hurt(ctx.policy, token, amount, {
    crit: false,
    temporaryHitPoints,
    endures,
  });
  const events = await effectLines(
    ctx.actor,
    { what: 'damage', amount, damageTypeId },
    token,
    null,
    ctx.nextId,
  );
  events.push(...(await fallLines(ctx.actor, harm, token, null, ctx.nextId)));
  return done({
    tokens: [harm.token],
    sheets: harm.sheet ? [harm.sheet] : [],
    events,
    result: {
      damage: amount,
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
  const { change, sheet, gained } = healed(ctx.policy, token, amount);
  if (gained <= 0) return refuse('at_full_health');
  return done({
    tokens: [change],
    sheets: sheet ? [sheet] : [],
    events: await effectLines(ctx.actor, { what: 'heal', amount: gained }, token, null, ctx.nextId),
    result: { hitPoints: change.hpCurrent as number },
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

const burstCells = ({ map }: LoadedBoard, burst: Burst) =>
  areaCells({ shape: 'sphere', ...burst }, map);

function reachedBy(board: LoadedBoard, burst: Burst) {
  const { map, tokens } = board;
  const inside = new Set(burstCells(board, burst));
  return tokens.filter(
    (token) =>
      footprintCells(token).some((cell) => inside.has(cellCode(cell))) &&
      clearLine(map, { ...burst, size: 1 }, token),
  );
}

async function save(
  ctx: EffectContext,
  token: BoardToken,
  request: SaveEffect,
): Promise<EffectPlanReply> {
  const { label, abilityId, dc, damage, damageTypeId, halfOnSuccess, conditionId, burst } = request;
  const caught = burst
    ? [token, ...reachedBy(ctx.board, burst).filter(({ id }) => id !== token.id)]
    : [token];
  const targets = caught.filter((one) => one.copyOf === null && canFight(one));
  if (targets.length === 0) return refuse('invalid_target');
  if (damage !== null && (!isPlainDamage(damage) || !isSlug(damageTypeId))) {
    return refuse('invalid_save');
  }
  if (conditionId !== null && !ctx.conditions?.includes(conditionId)) {
    return refuse('unknown_condition');
  }
  const fighters = await ctx.fighters.of(ctx.board, targets);
  // Written before the saves: its ids must not tell how many targets there are.
  const drawn = burst
    ? await areaLines(
        ctx.actor,
        {
          shape: 'sphere',
          damageTypeId,
          cells: unsheltered(ctx.board.map, { ...burst, size: 1 }, burstCells(ctx.board, burst)),
          seen: ctx.seenNow(),
        },
        null,
        ctx.nextId,
      )
    : [];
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
    targets,
  });
  if (!resolved.ok) return refuse(resolved.error);
  if (resolved.events.length === 0) return refuse('no_change');
  const saved = resolved.saves[0] as SaveResult;
  return done({
    tokens: resolved.tokens,
    sheets: resolved.sheets,
    events: [...drawn, ...resolved.events],
    result: {
      ...(burst && { saves: JSON.stringify(resolved.saves) }),
      outcome: saved.outcome,
      total: saved.total,
      natural: saved.natural,
      ...(saved.damage === undefined ? {} : { damage: saved.damage }),
      ...(saved.fell ? { fell: saved.fell } : {}),
    },
  });
}

/** Out of a combat whoever heals walks up to whom it heals. */
async function castHealing(
  ctx: EffectContext,
  caster: BoardToken,
  { spellId, level, targetIds }: Extract<EffectRequest, { kind: 'cast' }>,
): Promise<EffectPlanReply> {
  const { characterId } = caster;
  const { campaignId, tokens } = ctx.board;
  if (characterId === null) return refuse('spell_not_ready');
  if (!isUp(caster)) return refuse('cannot_act');
  const read = await ctx.casters.ready(campaignId, characterId, { spellId, level });
  if (!read.ok) return refuse(read.error);
  const { spell } = read;
  if (spell.effect.kind !== 'heal' || targetIds.length === 0 || targetIds.length > spell.targets) {
    return refuse('invalid_request');
  }
  const targets = tokens.filter(({ id }) => targetIds.includes(id));
  if (targets.length < new Set(targetIds).size) return refuse('target_not_found');
  if (!targets.every(canHeal)) return refuse('invalid_target');
  const mended = await mend(ctx, spell, targets, caster);
  if (!mended.ok) return refuse(mended.error);
  const { told, events, sheets, ...written } = mended.done;
  return done({
    ...written,
    sheets: [...sheets, ...slotSpent(characterId, spell)],
    events: [...castLines(ctx.actor, caster, spell), ...events],
    result: { cast: JSON.stringify({ spellId, ...told }) },
  });
}

/** Whoever is healed is walked up to, as with a spell. */
async function useFeature(
  ctx: EffectContext,
  user: BoardToken,
  { featureId, targetId = user.id, amount }: Extract<EffectRequest, { kind: 'feature' }>,
): Promise<EffectPlanReply> {
  const { characterId } = user;
  if (!isUp(user)) return refuse('cannot_act');
  const fighter = (await ctx.fighters.of(ctx.board, [user])).get(user.id);
  const feature = fighter?.features?.find(({ id }) => id === featureId);
  if (characterId === null || !feature?.counter) return refuse('unknown_feature');
  const { counter, spent, cost = 1 } = feature;
  const pool = counter.max - spent;
  if (pool < cost) return refuse('no_uses_left');
  const target = touchesNobody(featureId)
    ? user
    : ctx.board.tokens.find(({ id }) => id === targetId);
  if (!target) return refuse('target_not_found');
  if (!isTouchable(target)) return refuse('invalid_target');
  const says = { what: 'action', actionId: featureId } as const;
  const said = await effectLines(ctx.actor, says, user, null, ctx.nextId);
  const mended = await healWith(ctx, { ...feature, id: featureId }, target, { amount, pool });
  if (!mended.ok) return refuse(mended.error);
  const { change, sheet = null, uses = cost, events } = mended.done;
  return done({
    tokens: change ? [change] : [],
    sheets: sheetsOf(characterId, sheet, { counterId: counter.id, max: counter.max, uses }),
    events: [...said, ...events],
    result: { poolLeft: pool - uses },
  });
}

/** Amounts are final: defences are not applied again. */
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
    case 'cast':
      return castHealing(ctx, token, request);
    case 'feature':
      return useFeature(ctx, token, request);
  }
}

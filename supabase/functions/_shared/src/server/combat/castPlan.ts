// Generated from src/server/combat/castPlan.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type BoardToken, isShownToPlayers } from '../../domain/board/BoardToken.ts';
import { canFight } from '../../domain/board/vitalStatus.ts';
import type { DirectSpell } from '../../domain/character/DirectSpell.ts';
import { plusDamage } from '../../domain/dice/plainDamage.ts';
import type { SpellArea, SpellEffect } from '../../domain/rules/RuleProfile.ts';
import type { CastAct } from './actBody.ts';
import type { Plan, PlanReply } from './actContext.ts';
import { type AttackResult, planAttack } from './attackPlan.ts';
import { createBlows } from './blows.ts';
import { aimedAt, bestCaught, caughtIn, refused } from './castTargets.ts';
import { areaLines, effectLines, groupSees } from './combatLog.ts';
import { leftOf, spentWhole } from './economy.ts';
import { healed } from './healing.ts';
import type { Casters, CombatEvent, SheetChange, TokenChange } from './ports.ts';
import type { SaveContext } from './savePlan.ts';
import { resolveSaves, type Save, type SaveResult } from './saveResolution.ts';

export type CastContext = SaveContext & { casters: Casters };

export type CastResult = {
  spellId: string;
  /** Of the slot, or of the spell when it takes none; not for a cantrip. */
  level?: number;
  /** One for each ray. */
  attacks?: (AttackResult & { targetId: string })[];
  saves?: SaveResult[];
  heals?: { tokenId: string; amount: number; hitPoints: number }[];
};

type Of<Kind extends SpellEffect['kind']> = Extract<SpellEffect, { kind: Kind }>;
type Done = {
  tokens: readonly TokenChange[];
  sheets: readonly SheetChange[];
  events: readonly CombatEvent[];
  told: Omit<CastResult, 'spellId' | 'level'>;
};
type DoneReply = { ok: true; done: Done } | Extract<PlanReply<never>, { ok: false }>;

/** Rays and darts left without a target go round again over those named. */
const spread = (targets: readonly BoardToken[], count: number): BoardToken[] =>
  Array.from({ length: count }, (_, index) => targets[index % targets.length] as BoardToken);

/** A ray meant for who has already fallen is lost. */
async function shoot(
  ctx: CastContext,
  { name, dice, targets: count, attackBonus }: DirectSpell,
  { melee = false, rangeFeet, damageTypeId }: Of<'attack'>,
  targets: readonly BoardToken[],
): Promise<DoneReply> {
  const blows = createBlows(ctx.state.board);
  const events: CombatEvent[] = [];
  const attacks: (AttackResult & { targetId: string })[] = [];
  const spell = {
    name,
    bonus: attackBonus,
    reachFeet: melee ? rangeFeet : null,
    normalFeet: melee ? null : rangeFeet,
    longFeet: null,
    damage: [{ dice, damageTypeId }],
  };
  for (const { id } of spread(targets, count)) {
    const board = blows.board();
    if (!canFight(board.tokens.find((token) => token.id === id) as BoardToken)) continue;
    const planned = await planAttack(
      { ...ctx, state: { ...ctx.state, board }, fighters: blows.fightersFrom(ctx.fighters) },
      { targetId: id, source: { spell }, economy: 'none' },
    );
    if (!planned.ok) return planned;
    blows.add(planned.plan);
    events.push(...planned.plan.events);
    attacks.push({ targetId: id, ...planned.plan.result });
  }
  return {
    ok: true,
    done: { tokens: blows.tokens(), sheets: blows.sheets(), events, told: { attacks } },
  };
}

/** Nobody is told what a creature the group does not see did. */
const toldTo = ({ role }: CastContext, targets: readonly BoardToken[], saves: SaveResult[]) =>
  saves.filter((_, index) => role === 'gm' || isShownToPlayers(targets[index] as BoardToken));

async function strike(ctx: CastContext, save: Save, targets: readonly BoardToken[]) {
  const { board, combat } = ctx.state;
  const resolved = await resolveSaves(ctx, await ctx.fighters.of(board, targets), {
    save,
    source: ctx.member.token,
    targets,
    dodging: (id) => combat.combatants.some((one) => one.tokenId === id && one.dodging),
  });
  return resolved.ok ? { ...resolved, saves: toldTo(ctx, targets, resolved.saves) } : resolved;
}

function caughtBy(ctx: CastContext, act: CastAct, area: SpellArea, rangeFeet: number) {
  const { point, targetIds } = act;
  if (point) return caughtIn(ctx, area, rangeFeet, { point });
  const [id] = targetIds;
  if (id === undefined) return bestCaught(ctx, area, rangeFeet);
  const target = ctx.state.board.tokens.find((token) => token.id === id);
  return !target || (ctx.role === 'player' && !isShownToPlayers(target))
    ? refused('target_not_found')
    : caughtIn(ctx, area, rangeFeet, { target });
}

async function burst(
  ctx: CastContext,
  { name, dice, saveDc }: DirectSpell,
  effect: Of<'save'>,
  act: CastAct,
): Promise<DoneReply> {
  const { abilityId, damageTypeId, halfOnSuccess, rangeFeet, area } = effect;
  const save = {
    name,
    abilityId,
    dc: saveDc,
    damage: [{ dice, damageTypeId }],
    halfOnSuccess,
  };
  let targets: readonly BoardToken[];
  let drawn: CombatEvent[] = [];
  if (area === undefined) {
    const aimed = aimedAt(ctx, act.targetIds, { rangeFeet, heals: false });
    if (!aimed.ok) return aimed;
    targets = aimed.targets;
  } else {
    const caught = caughtBy(ctx, act, area, rangeFeet);
    if (!caught.ok) return caught;
    targets = caught.targets;
    drawn = await areaLines(
      ctx.actor,
      { shape: area.shape, damageTypeId, cells: caught.cells, seen: ctx.seenNow() },
      ctx.member.token,
      ctx.nextId,
    );
  }
  const struck = await strike(ctx, save, targets);
  if (!struck.ok) return struck;
  const { saves, events, ...written } = struck;
  return { ok: true, done: { ...written, events: [...drawn, ...events], told: { saves } } };
}

/** All the darts of a creature hit it at once. */
async function pelt(
  ctx: CastContext,
  { name, targets: count }: DirectSpell,
  { dice: { count: dice, die, plus = 0 }, damageTypeId }: Of<'sure'>,
  targets: readonly BoardToken[],
): Promise<DoneReply> {
  const darts = spread(targets, count);
  const tokens: TokenChange[] = [];
  const sheets: SheetChange[] = [];
  const events: CombatEvent[] = [];
  const saves: SaveResult[] = [];
  for (const target of new Set(darts)) {
    const own = darts.filter((one) => one === target).length;
    const damage = [{ dice: plusDamage(`${dice * own}d${die}`, plus * own), damageTypeId }];
    // Stryker disable next-line StringLiteral,BooleanLiteral: equivalent, nobody rolls
    const unavoidable = { abilityId: 'dex', dc: null, halfOnSuccess: false } as const;
    const struck = await strike(ctx, { name, damage, ...unavoidable }, [target]);
    if (!struck.ok) return struck;
    tokens.push(...struck.tokens);
    sheets.push(...struck.sheets);
    events.push(...struck.events);
    saves.push(...struck.saves);
  }
  return { ok: true, done: { tokens, sheets, events, told: { saves } } };
}

/** Rolled once for all, and once for each. */
async function mend(
  ctx: CastContext,
  { name, dice, modifier }: DirectSpell,
  targets: readonly BoardToken[],
): Promise<DoneReply> {
  const { token: caster } = ctx.member;
  if (targets.every(({ hpCurrent, hpMax }) => hpCurrent === hpMax))
    return refused('at_full_health');
  const rolled = await ctx.roll({
    spec: plusDamage(dice, modifier),
    purpose: name,
    visibility: groupSees([caster]) ? 'public' : 'gm',
  });
  if (!rolled.ok) return rolled;
  const tokens: TokenChange[] = [];
  const sheets: SheetChange[] = [];
  const events: CombatEvent[] = [];
  const heals: CastResult['heals'] = [];
  for (const target of new Set(targets)) {
    const { change, sheet, gained } = healed(ctx.policy, target, Math.max(0, rolled.roll.total));
    if (gained <= 0) continue;
    const effect = { what: 'heal', amount: gained } as const;
    events.push(...(await effectLines(ctx.actor, effect, target, caster, ctx.nextId)));
    tokens.push(change);
    if (sheet) sheets.push(sheet);
    heals.push({ tokenId: target.id, amount: gained, hitPoints: change.hpCurrent as number });
  }
  return { ok: true, done: { tokens, sheets, events, told: { heals } } };
}

async function resolve(ctx: CastContext, spell: DirectSpell, act: CastAct): Promise<DoneReply> {
  const { effect } = spell;
  if (effect.kind === 'save') return burst(ctx, spell, effect, act);
  const heals = effect.kind === 'heal';
  const aimed = aimedAt(ctx, act.targetIds, { rangeFeet: effect.rangeFeet, heals });
  if (!aimed.ok) return aimed;
  const { targets } = aimed;
  if (effect.kind === 'attack') return shoot(ctx, spell, effect, targets);
  return effect.kind === 'sure' ? pelt(ctx, spell, effect, targets) : mend(ctx, spell, targets);
}

/** Spends the slot and the action only with what the spell does: refused, it costs nothing. */
export async function planCast(
  ctx: CastContext,
  act: CastAct,
): Promise<PlanReply<{ cast: CastResult }>> {
  const { state, member, policy, actor } = ctx;
  const { token, row } = member;
  const { characterId } = token;
  if (characterId === null) return refused('spell_not_ready');
  const { spellId, slotLevel: level } = act;
  const read = await ctx.casters.ready(state.board.campaignId, characterId, { spellId, level });
  if (!read.ok) return read;
  const { spell } = read;
  const { economy, effect, line, slot } = spell;

  const allowance = policy.allowance(
    // Stryker disable next-line ObjectLiteral: equivalent, only whether it can act is read
    { speedFeet: token.speedFeet, attacksPerAction: 1 },
    { conditions: token.conditions, exhaustion: token.exhaustion, dodging: row.dodging },
  );
  const left = leftOf(economy, row, allowance);
  if (left !== 'ok') return refused(left);
  // The action a surge gives back may not be for magic.
  if (economy === 'action' && row.surged) return refused('nothing_left');
  if (act.targetIds.length > spell.targets) return refused('invalid_request');
  const falls = 'area' in effect;
  if (!falls && act.targetIds.length === 0) return refused('invalid_request');

  const said: CombatEvent[] = line
    ? [{ actor, kind: 'award', visibility: 'all', body: { who: [token.label], ...line } }]
    : [];
  const resolved = await resolve(ctx, spell, act);
  if (!resolved.ok) return resolved;
  const { tokens, sheets, events, told } = resolved.done;
  const plan: Plan<{ cast: CastResult }> = {
    tokens: [...tokens],
    sheets: [...sheets, ...(slot ? [{ characterId, slot }] : [])],
    spent: [spentWhole(economy, token.id)],
    events: [...said, ...events],
    result: { cast: { spellId, ...(line && { level: line.amount }), ...told } },
  };
  return { ok: true, plan };
}

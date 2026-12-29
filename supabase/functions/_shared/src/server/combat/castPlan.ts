// Generated from src/server/combat/castPlan.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { cellCode } from '../../domain/board/areaCells.ts';
import { type BoardToken, isShownToPlayers } from '../../domain/board/BoardToken.ts';
import { distanceFeet } from '../../domain/board/distance.ts';
import { INNATE_SORCERY } from '../../domain/board/tokenConditions.ts';
import { canFight } from '../../domain/board/vitalStatus.ts';
import type { DirectSpell } from '../../domain/character/DirectSpell.ts';
import { freeKey } from '../../domain/character/spellSlots.ts';
import { plusDamage } from '../../domain/dice/plainDamage.ts';
import type { SpellEffect } from '../../domain/rules/RuleProfile.ts';
import type { LoadedBoard } from '../board/ports.ts';
import type { CastAct } from './actBody.ts';
import type { Plan, PlanReply } from './actContext.ts';
import { withAftermath } from './aftermath.ts';
import { criticalDamage } from './attackDice.ts';
import { type AttackResult, planAttack } from './attackPlan.ts';
import { createBlows } from './blows.ts';
import {
  aimedAt,
  bestCaught,
  caughtIn,
  type Falls,
  isFriendSeen,
  leapFrom,
  refused,
  restsBy,
  spotsWhere,
} from './castTargets.ts';
import { areaLines, effectLines, groupSees } from './combatLog.ts';
import { leftOf, spentWhole } from './economy.ts';
import { healed } from './healing.ts';
import type { LastingEffect, TurnEdge } from './lastingEffects.ts';
import { castLines, mend, type SpellHeal, slotSpent } from './mending.ts';
import {
  type Casters,
  type CombatEvent,
  type Fighter,
  hitIn,
  lastMeleeHit,
  type SheetChange,
  type SpentChange,
  type TokenChange,
} from './ports.ts';
import { clearLine } from './reach.ts';
import type { SaveContext } from './savePlan.ts';
import { resolveSaves, type Save, type SaveResult } from './saveResolution.ts';

export type CastContext = SaveContext & {
  casters: Casters;
  /** A reaction needs no turn. */
  inTurn: boolean;
};

export type CastResult = {
  spellId: string;
  /** Of the slot, or of the spell when it takes none; not for a cantrip. */
  level?: number;
  /** One for each ray. */
  attacks?: (AttackResult & { targetId: string })[];
  saves?: SaveResult[];
  heals?: SpellHeal[];
  /** The server goes on doing it turn after turn. */
  lasts?: true;
  /** What doing it again takes in its next turns, with no slot. */
  again?: 'action' | 'bonus';
};

type Of<Kind extends SpellEffect['kind']> = Extract<SpellEffect, { kind: Kind }>;
type Done = {
  tokens: readonly TokenChange[];
  sheets: readonly SheetChange[];
  events: readonly CombatEvent[];
  told: Omit<CastResult, 'spellId' | 'level' | 'lasts' | 'again'>;
  /** Whom it goes on hurting later. */
  burnt?: readonly string[];
  lasting?: LastingEffect;
  /** It takes its slot and is not kept up. */
  fades?: boolean;
};
type DoneReply = { ok: true; done: Done } | Extract<PlanReply<never>, { ok: false }>;

/** Rays and darts left without a target go round again over those named. */
const spread = (targets: readonly BoardToken[], count: number): BoardToken[] =>
  Array.from({ length: count }, (_, index) => targets[index % targets.length] as BoardToken);

// Stryker disable next-line StringLiteral,BooleanLiteral: equivalent, nobody rolls
const UNAVOIDABLE = { abilityId: 'dex', dc: null, halfOnSuccess: false } as const;

/** Half of the damage of a ray that missed. */
async function graze(
  ctx: CastContext,
  { name, dice }: DirectSpell,
  damageTypeId: string,
  target: BoardToken,
) {
  const rolled = await ctx.roll({
    spec: dice,
    purpose: name,
    visibility: groupSees([ctx.member.token]) ? 'public' : 'gm',
  });
  if (!rolled.ok) return rolled;
  const damage = [{ dice: String(Math.floor(rolled.roll.total / 2)), damageTypeId }];
  return strike(ctx, { name, damage, ...UNAVOIDABLE }, [target]);
}

/** What it does around whom it was aimed at, friends and its own caster too. */
async function shatter(
  ctx: CastContext,
  board: LoadedBoard,
  { name, also: dice, saveDc }: DirectSpell,
  { abilityId, damageTypeId, aroundFeet }: NonNullable<Of<'attack'>['also']>,
  target: BoardToken,
) {
  const near = board.tokens.filter(
    (token) =>
      token.copyOf === null &&
      canFight(token) &&
      distanceFeet(board.map, target, token) <= aroundFeet &&
      clearLine(board.map, target, token),
  );
  const damage = [{ dice: dice as string, damageTypeId }];
  const save = { name, abilityId, dc: saveDc, damage, halfOnSuccess: false };
  return strike({ ...ctx, state: { ...ctx.state, board } }, save, near);
}

/** A ray meant for who has already fallen is lost. */
async function shoot(
  ctx: CastContext,
  spell: DirectSpell,
  { melee = false, rangeFeet, damageTypeId, drains, leapFeet = 0, also }: Of<'attack'>,
  targets: readonly BoardToken[],
): Promise<DoneReply> {
  const { name, dice, targets: count, attackBonus, once = 0, halfOnMiss, ofSorcerer } = spell;
  const blows = createBlows(ctx.state.board);
  let left = once;
  let leaps = spell.leaps ?? 0;
  const saves: SaveResult[] = [];
  const events: CombatEvent[] = [];
  const attacks: (AttackResult & { targetId: string })[] = [];
  const heals: SpellHeal[] = [];
  // Stryker disable next-line ArrayDeclaration: equivalent, nobody has that id
  const burnt: string[] = [];
  const ray = {
    name,
    bonus: attackBonus,
    reachFeet: melee ? rangeFeet : null,
    normalFeet: melee ? null : rangeFeet,
    longFeet: null,
    favoured: ofSorcerer === true,
    explodes: spell.explodes,
    leaps: leaps > 0,
  };
  const aims = spread(targets, count).map(({ id }) => id);
  for (const id of aims) {
    const board = blows.board();
    const target = board.tokens.find((token) => token.id === id) as BoardToken;
    if (!canFight(target)) continue;
    const now = {
      ...ctx,
      state: { ...ctx.state, board },
      fighters: blows.fightersFrom(ctx.fighters),
    };
    const damage = [{ dice: plusDamage(dice, left), damageTypeId }];
    const planned = await planAttack(now, {
      targetId: id,
      source: { spell: { ...ray, damage } },
      economy: 'none',
    });
    if (!planned.ok) return planned;
    const { result } = planned.plan;
    blows.add(planned.plan);
    events.push(...planned.plan.events);
    attacks.push({ targetId: id, ...result });
    if ((result.damage ?? 0) > 0) burnt.push(id);
    if (result.damage !== undefined) left = 0;
    const caster = blows.board().tokens.find((token) => token.id === ctx.member.token.id);
    const taken = drains ? Math.floor((result.damage ?? 0) / 2) : 0;
    const { gained, change, sheet } = healed(ctx.policy, caster as BoardToken, taken);
    if (gained > 0) {
      blows.add({ tokens: [change], sheets: [sheet as SheetChange] });
      const effect = { what: 'heal', amount: gained } as const;
      events.push(...(await effectLines(ctx.actor, effect, ctx.member.token, null, ctx.nextId)));
      heals.push({ tokenId: change.id, amount: gained, hitPoints: change.hpCurrent as number });
    }
    if (result.twins && leaps > 0) {
      const after = { ...now, state: { ...now.state, board: blows.board() } };
      const next = leapFrom(after, target, { rangeFeet, leapFeet }, aims);
      if (next) aims.push(next.id);
      leaps -= 1;
    }
    if (also) {
      const shattered = await shatter(now, blows.board(), spell, also, target);
      if (!shattered.ok) return shattered;
      blows.add(shattered);
      events.push(...shattered.events);
      saves.push(...shattered.saves);
    }
    if (!halfOnMiss || result.outcome !== 'miss' || target.copyOf !== null) continue;
    const grazed = await graze(now, spell, damageTypeId, target);
    if (!grazed.ok) return grazed;
    blows.add(grazed);
    events.push(...grazed.events);
    const { damage: lost, fell } = grazed.saves[0] as SaveResult;
    Object.assign(attacks.at(-1) as AttackResult, { damage: lost, ...(fell && { fell }) });
  }
  return {
    ok: true,
    done: {
      tokens: blows.tokens(),
      sheets: blows.sheets(),
      events,
      told: {
        attacks,
        ...(heals.length > 0 && { heals }),
        ...(saves.length > 0 && { saves }),
      },
      burnt,
    },
  };
}

/** Nobody is told what a creature the group does not see did. */
const toldTo = ({ role }: CastContext, targets: readonly BoardToken[], saves: SaveResult[]) =>
  saves.filter((_, index) => role === 'gm' || isShownToPlayers(targets[index] as BoardToken));

/** `failed`: somebody did not save; `burnt`: who of them took harm. */
type Struck =
  | (Extract<Awaited<ReturnType<typeof resolveSaves>>, { ok: true }> & {
      failed?: boolean;
      burnt: string[];
    })
  | Extract<Awaited<ReturnType<typeof resolveSaves>>, { ok: false }>;
const NOBODY: Struck = {
  ok: true,
  tokens: [],
  sheets: [],
  events: [],
  saves: [],
  burnt: [],
};

async function strike(
  ctx: CastContext,
  save: Save,
  targets: readonly BoardToken[],
): Promise<Struck> {
  if (targets.length === 0) return NOBODY;
  const { board, combat } = ctx.state;
  const resolved = await resolveSaves(ctx, await ctx.fighters.of(board, targets), {
    save,
    source: ctx.member.token,
    targets,
    dodging: (id) => combat.combatants.some((one) => one.tokenId === id && one.dodging),
  });
  if (!resolved.ok) return resolved;
  const { saves } = resolved;
  const failed = saves.filter(({ outcome }) => outcome === 'failure');
  const burnt = failed.filter(({ damage = 0 }) => damage > 0);
  return {
    ...resolved,
    saves: toldTo(ctx, targets, saves),
    failed: failed.length > 0,
    burnt: burnt.map(({ tokenId }) => tokenId),
  };
}

function caughtBy(ctx: CastContext, act: CastAct, falls: Falls) {
  const { point, targetIds } = act;
  if (point) return caughtIn(ctx, falls, { point });
  const [id] = targetIds;
  if (id === undefined) return bestCaught(ctx, falls);
  const target = ctx.state.board.tokens.find((token) => token.id === id);
  return !target || (ctx.role === 'player' && !isShownToPlayers(target))
    ? refused('target_not_found')
    : bestCaught(ctx, falls, target);
}

/** What it will do again, to whom it `reach`es. */
const lastingOf = (
  { name, dice, saveDc }: DirectSpell,
  effect: Pick<Of<'save'>, 'abilityId' | 'damageTypeId' | 'halfOnSuccess' | 'conditionId'>,
  when: TurnEdge,
  reach: LastingEffect['reach'],
  spares: readonly BoardToken[] = [],
): LastingEffect => ({
  name,
  when,
  save: { abilityId: effect.abilityId, dc: saveDc },
  damage: { dice, damageTypeId: effect.damageTypeId },
  halfOnSuccess: effect.halfOnSuccess,
  conditionId: effect.conditionId ?? null,
  reach,
  spares: spares.map(({ id }) => id),
});

/** Its caster leaves out every friend it sees. */
const surround = (ctx: CastContext, spell: DirectSpell, effect: Of<'aura'>): DoneReply => {
  const { lasts, aroundFeet } = effect;
  const friends = ctx.state.board.tokens.filter(
    (token) => isFriendSeen(token) && token.id !== ctx.member.token.id,
  );
  const lasting = lastingOf(spell, effect, lasts, { aroundFeet }, friends);
  return { ok: true, done: { tokens: [], sheets: [], events: [], told: {}, lasting } };
};

/** A foe, when nobody was named. */
const foremost = (targets: readonly BoardToken[]): BoardToken | undefined =>
  targets.find(({ side }) => side === 'foe') ?? targets[0];

const SPOTS = 3;

const feetLeft = ({ policy, member: { token, row } }: CastContext): number =>
  policy.allowance(
    // Stryker disable next-line ObjectLiteral: equivalent, only how far it walks is read
    { speedFeet: token.speedFeet, attacksPerAction: 1 },
    { conditions: token.conditions, exhaustion: token.exhaustion, dodging: row.dodging },
  ).movementFeet - row.movedFeet;

async function burst(
  ctx: CastContext,
  spell: DirectSpell,
  effect: Of<'save'>,
  act: CastAct,
): Promise<DoneReply> {
  const { name, dice, also: alsoDice, saveDc, spares = 0 } = spell;
  const { abilityId, damageTypeId, halfOnSuccess, rangeFeet, area, also, leapFeet } = effect;
  const { conditionId, lasts, nearFeet = 0 } = effect;
  const save = {
    name,
    abilityId,
    dc: saveDc,
    damage: [
      { dice, damageTypeId },
      ...(also ? [{ dice: alsoDice as string, damageTypeId: also.damageTypeId }] : []),
    ],
    halfOnSuccess,
    ...(conditionId && { conditionId }),
  };
  let lasting: LastingEffect | undefined;
  let targets: readonly BoardToken[];
  let drawn: CombatEvent[] = [];
  if (area === undefined) {
    const aimed = aimedAt(ctx, act.targetIds, { rangeFeet, heals: false });
    if (!aimed.ok) return aimed;
    targets = [...new Set(aimed.targets)];
    const { map } = ctx.state.board;
    const [first] = targets;
    if (first && targets.some((one) => distanceFeet(map, first, one) > (leapFeet ?? 0))) {
      return refused('out_of_range');
    }
  } else {
    const falls = { area, rangeFeet, spares, stays: lasts !== undefined };
    const caught = caughtBy(ctx, act, falls);
    if (!caught.ok) return caught;
    const settles = nearFeet > 0 && !spell.repeats;
    const at = settles ? restsBy(ctx, caught.at, rangeFeet) : caught.at;
    if (!at) return refused('no_room');
    targets = settles ? [] : caught.targets;
    const ofGroup = ctx.member.token.side !== 'foe';
    if (ofGroup && act.sparesFriends && targets.some(isFriendSeen)) {
      const from = spotsWhere(ctx, feetLeft(ctx), SPOTS, (moved) => {
        const there = caughtBy(moved, act, falls);
        return there.ok && !there.targets.some(isFriendSeen);
      });
      return { ...refused('friends_there'), from };
    }
    if (lasts) {
      const reach = { area: { ...area, ...at }, beyondFeet: nearFeet };
      lasting = lastingOf(spell, effect, lasts, reach);
    }
    const cells = settles ? [cellCode(at)] : caught.cells;
    drawn = await areaLines(
      ctx.actor,
      { shape: area.shape, damageTypeId, cells, seen: ctx.seenNow() },
      ctx.member.token,
      ctx.nextId,
    );
  }
  const [first] = act.targetIds;
  const hinders = spell.heightened ? (first ?? foremost(targets)?.id) : undefined;
  const struck = await strike(ctx, { ...save, hinders }, targets);
  if (!struck.ok) return struck;
  const { saves, events, ...written } = struck;
  return {
    ok: true,
    done: {
      ...written,
      events: [...drawn, ...events],
      told: { saves },
      ...(lasting && { lasting }),
    },
  };
}

/** All the darts of a creature hit it at once. */
async function pelt(
  ctx: CastContext,
  { name, targets: count, once = 0 }: DirectSpell,
  { dice: { count: dice, die, plus = 0 }, damageTypeId }: Of<'sure'>,
  targets: readonly BoardToken[],
): Promise<DoneReply> {
  const darts = spread(targets, count);
  const tokens: TokenChange[] = [];
  const sheets: SheetChange[] = [];
  const events: CombatEvent[] = [];
  const saves: SaveResult[] = [];
  for (const [index, target] of [...new Set(darts)].entries()) {
    const own = darts.filter((one) => one === target).length;
    const added = plus * own + (index === 0 ? once : 0);
    const damage = [{ dice: plusDamage(`${dice * own}d${die}`, added), damageTypeId }];
    const struck = await strike(ctx, { name, damage, ...UNAVOIDABLE }, [target]);
    if (!struck.ok) return struck;
    tokens.push(...struck.tokens);
    sheets.push(...struck.sheets);
    events.push(...struck.events);
    saves.push(...struck.saves);
  }
  return { ok: true, done: { tokens, sheets, events, told: { saves } } };
}

/** Put on another only once the one that had it has fallen. */
async function curse(
  ctx: CastContext,
  { name, dice }: DirectSpell,
  { damageTypeId }: Of<'curse'>,
  targets: readonly BoardToken[],
): Promise<DoneReply> {
  const { board } = ctx.state;
  const { token } = ctx.member;
  const caster = (await ctx.fighters.of(board, [token])).get(token.id) as Fighter;
  const targetIds = targets.map(({ id }) => id);
  const had = board.tokens.filter(({ id }) => caster.curse?.targetIds.includes(id));
  if (had.some(canFight)) return refused('already_active');
  const lasting: LastingEffect = {
    name,
    when: 'hit',
    save: null,
    damage: { dice, damageTypeId },
    halfOnSuccess: false,
    conditionId: null,
    reach: { targetIds },
    spares: [],
  };
  return { ok: true, done: { tokens: [], sheets: [], events: [], told: {}, lasting } };
}

const isReadied = ({ effect, repeats }: DirectSpell): boolean =>
  // Stryker disable next-line ConditionalExpression: equivalent, no other kind has it
  effect.kind === 'attack' && effect.readies === true && !repeats;

async function smite(
  ctx: CastContext,
  { name, dice }: DirectSpell,
  { damageTypeId, against }: Of<'smite'>,
  { targetIds: [named] }: CastAct,
): Promise<DoneReply> {
  const hit = lastMeleeHit(ctx.member.row);
  const { board } = ctx.state;
  const target = board.tokens.find(({ id }) => id === hit?.tokenId);
  if (!hit || !target || !canFight(target) || (named ?? target.id) !== target.id) {
    return refused('invalid_target');
  }
  const theirs = (await ctx.fighters.of(board, [target])).get(target.id) as Fighter;
  const more = against?.creatureTypeIds.some((id) => id === theirs.creatureTypeId)
    ? against.count
    : 0;
  const [count, die] = dice.split('d');
  const all = `${Number(count) + more}d${die}`;
  const damage = [{ dice: hit.crit ? criticalDamage(all) : all, damageTypeId }];
  const struck = await strike(ctx, { name, damage, ...UNAVOIDABLE }, [target]);
  if (!struck.ok) return struck;
  const { saves, ...written } = struck;
  return { ok: true, done: { ...written, told: { saves } } };
}

const LARGE = 2;

/** On whoever took the last blow of a weapon; saved, it is over. */
async function snare(
  ctx: CastContext,
  { name, dice, saveDc }: DirectSpell,
  { abilityId, conditionId, damageTypeId }: Of<'snare'>,
  { targetIds: [named] }: CastAct,
): Promise<DoneReply> {
  const hitId = hitIn(ctx.member.row).at(-1);
  const target = ctx.state.board.tokens.find(({ id }) => id === hitId);
  if (!target || !canFight(target) || (named ?? target.id) !== target.id) {
    return refused('invalid_target');
  }
  const struck = await strike(
    ctx,
    {
      name,
      abilityId,
      dc: saveDc,
      damage: [],
      // Stryker disable next-line BooleanLiteral: equivalent, it does no damage
      halfOnSuccess: false,
      conditionId,
      favours: target.size >= LARGE ? target.id : undefined,
    },
    [target],
  );
  if (!struck.ok) return struck;
  const { failed, saves, ...written } = struck;
  const lasting: LastingEffect = {
    name,
    when: 'start',
    save: null,
    damage: { dice, damageTypeId },
    halfOnSuccess: false,
    conditionId: null,
    reach: { targetIds: [target.id] },
    spares: [],
  };
  return {
    ok: true,
    done: { ...written, told: { saves }, ...(failed ? { lasting } : { fades: true }) },
  };
}

/** One of the creature whose turn it is does not end with that turn. */
function burnsOn(
  { state: { combat }, member: { token, row: own } }: CastContext,
  { name, later: dice, saveDc, effect }: DirectSpell,
  burnt: readonly string[],
): SpentChange[] {
  const { later } = effect;
  if (!later) return [];
  const { when, until } = later;
  const { damageTypeId } = effect as { damageTypeId: string };
  return combat.combatants
    .filter(({ tokenId }) => burnt.includes(tokenId))
    .map((row) => ({
      tokenId: row.tokenId,
      aftermath: withAftermath(row, {
        name,
        casterId: token.id,
        when,
        from: combat.round + (row.position === own.position ? 1 : 0),
        damage: { dice: dice as string, damageTypeId },
        save: until ? { abilityId: until, dc: saveDc } : null,
      }),
    }));
}

async function resolve(ctx: CastContext, spell: DirectSpell, act: CastAct): Promise<DoneReply> {
  const { effect } = spell;
  if (isReadied(spell)) {
    return { ok: true, done: { tokens: [], sheets: [], events: [], told: {} } };
  }
  if (effect.kind === 'smite') return smite(ctx, spell, effect, act);
  if (effect.kind === 'snare') return snare(ctx, spell, effect, act);
  if (effect.kind === 'aura') return surround(ctx, spell, effect);
  if (effect.kind === 'save') return burst(ctx, spell, effect, act);
  const heals = effect.kind === 'heal';
  const aimed = aimedAt(ctx, act.targetIds, { rangeFeet: effect.rangeFeet, heals });
  if (!aimed.ok) return aimed;
  const { targets } = aimed;
  if (effect.kind === 'curse') return curse(ctx, spell, effect, targets);
  if (effect.kind === 'attack') return shoot(ctx, spell, effect, targets);
  return effect.kind === 'sure'
    ? pelt(ctx, spell, effect, targets)
    : mend(ctx, spell, targets, ctx.member.token);
}

/** Innate sorcery makes a spell of a sorcerer harder to resist, and its attacks truer. */
const unleashed = (spell: DirectSpell, { conditions }: BoardToken): DirectSpell => {
  const ofSorcerer = spell.ofSorcerer === true && conditions.includes(INNATE_SORCERY);
  return { ...spell, ofSorcerer, saveDc: spell.saveDc + (ofSorcerer ? 1 : 0) };
};

/** Null when that is not one of the kinds it lets its caster choose. */
function ofKind(spell: DirectSpell, damageTypeId: string | undefined): DirectSpell | null {
  const { effect } = spell;
  const { damageTypeId: own, orTypeIds } = effect as Partial<Of<'attack'>>;
  if (damageTypeId === undefined || damageTypeId === own) return spell;
  return orTypeIds?.includes(damageTypeId)
    ? { ...spell, effect: { ...effect, damageTypeId } as SpellEffect }
    : null;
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
  const { spellId, slotLevel: level, metamagic } = act;
  const read = await ctx.casters.ready(state.board.campaignId, characterId, {
    spellId,
    level,
    metamagic,
  });
  if (!read.ok) return read;
  const chosen = ofKind(read.spell, act.damageTypeId);
  if (chosen === null) return refused('invalid_request');
  const spell = unleashed(chosen, token);
  const { economy, effect, line } = spell;

  if (!ctx.inTurn && economy !== 'reaction') return refused('not_your_turn');
  const allowance = policy.allowance(
    // Stryker disable next-line ObjectLiteral: equivalent, only whether it can act is read
    { speedFeet: token.speedFeet, attacksPerAction: 1 },
    { conditions: token.conditions, exhaustion: token.exhaustion, dodging: row.dodging },
  );
  const left = leftOf(economy, row, allowance);
  if (left !== 'ok') return refused(left);
  const takesSlot = ctx.inTurn && spell.slot !== undefined && spell.slot.key !== freeKey(spellId);
  if (takesSlot && row.marks.includes('slot')) return refused('one_slot_a_turn');
  // The action a surge gives back may not be for magic.
  if (economy === 'action' && row.surged) return refused('nothing_left');
  if (act.targetIds.length > spell.targets) return refused('invalid_request');
  const needsNobody =
    'area' in effect || ['aura', 'smite', 'snare'].includes(effect.kind) || isReadied(spell);
  if (!needsNobody && act.targetIds.length === 0) return refused('invalid_request');

  const resolved = await resolve(ctx, spell, act);
  if (!resolved.ok) return resolved;
  // Stryker disable next-line ArrayDeclaration: equivalent, nobody has that id
  const { tokens, sheets, events, told, lasting, burnt = [], fades } = resolved.done;
  const { concentrates: _, ...faded } = spell;
  const plan: Plan<{ cast: CastResult }> = {
    tokens: [...tokens],
    sheets: [...sheets, ...slotSpent(characterId, fades ? faded : spell, lasting)],
    spent: [
      { ...spentWhole(economy, token.id), ...(takesSlot && { marks: ['slot'] as const }) },
      ...burnsOn(ctx, spell, burnt),
    ],
    events: [...castLines(actor, token, spell), ...events],
    result: {
      cast: {
        spellId,
        ...(line && { level: line.amount }),
        ...told,
        ...(lasting && { lasts: true as const }),
        ...(effect.again && { again: effect.again }),
      },
    },
  };
  return { ok: true, plan };
}

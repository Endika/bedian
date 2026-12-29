// Generated from src/server/combat/attackPlan.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type BoardToken, isShownToPlayers } from '../../domain/board/BoardToken.ts';
import { distanceFeet } from '../../domain/board/distance.ts';
import { canFight } from '../../domain/board/vitalStatus.ts';
import { isFixedDamage } from '../../domain/dice/plainDamage.ts';
import type { AttackMode } from '../../domain/mechanics/CombatPolicy.ts';
import type { AttackAct, CustomAttack, Economy } from './actBody.ts';
import { type ActContext, mayMakeUp, type PlanReply } from './actContext.ts';
import { criticalDamage, rollD20 } from './attackDice.ts';
import { attackLines, effectLines, fallLines, groupNameOf, groupSees } from './combatLog.ts';
import type { CombatRoll, CombatRollFailure } from './combatRoller.ts';
import { type Fall, type Hurt, harmTo, lostBy } from './damage.ts';
import { leftOf, spentOn } from './economy.ts';
import {
  type CombatEvent,
  type Fighter,
  type FighterAttack,
  hitMark,
  type TurnMark,
} from './ports.ts';
import { clearLine, hostileNearby } from './reach.ts';

export type AttackResult = {
  total: number;
  natural: number;
  /** Null when it cannot be judged: no armour class, or a copy of one. */
  outcome: 'hit' | 'miss' | 'crit' | null;
  /** A player is told it of the party only. */
  against?: number;
  /** After defences. */
  damage?: number;
  fell?: Fall;
  /** Two of its dice were equal, so it goes on to another. */
  twins?: true;
  /** More with this same action; absent when there are none. */
  attacksLeft?: number;
};

/** A custom ranged attack reaches across any map. */
const CUSTOM_RANGE_FEET = 1000;
const CUSTOM_REACH_FEET = 5;

/** 'none': a feature has already paid for it. */
export type AskedAttack = {
  targetId: string;
  /** `spell`: what its caster rolls, already worked out. */
  source: AttackAct['source'] | { spell: Attack };
  economy: Economy | 'none';
};

type Attack = Omit<FighterAttack, 'source' | 'id'> & {
  /** Rolled with advantage. */
  favoured?: boolean;
  /** How many dice more those that show their highest may add. */
  explodes?: number | undefined;
  /** Goes on to another when two of its dice are equal. */
  leaps?: boolean;
};

const customAttack = ({ bonus, damage, damageTypeId, range }: CustomAttack): Attack => ({
  name: 'Ataque',
  bonus,
  reachFeet: range === 'melee' ? CUSTOM_REACH_FEET : null,
  normalFeet: range === 'ranged' ? CUSTOM_RANGE_FEET : null,
  longFeet: null,
  damage: [{ dice: damage, damageTypeId }],
});

function chosenAttack(source: AskedAttack['source'], fighter: Fighter): Attack | null {
  if ('spell' in source) return source.spell;
  if ('custom' in source) return customAttack(source.custom);
  const [kind, id] =
    'entry' in source ? (['entry', source.entry] as const) : (['weapon', source.weaponId] as const);
  return fighter.attacks?.find((one) => one.source === kind && one.id === id) ?? null;
}

type Reach = { ranged: boolean; longRange: boolean };

/** With its reach when near enough, else at range, else null. */
function reachOf(attack: Attack, feet: number): Reach | null {
  if (attack.reachFeet !== null && feet <= attack.reachFeet) {
    return { ranged: false, longRange: false };
  }
  if (attack.normalFeet === null || feet > (attack.longFeet ?? attack.normalFeet)) return null;
  return { ranged: true, longRange: feet > attack.normalFeet };
}

/** A copy (`isCopy`) is hit against the armour class of what it copies. */
type Duel = {
  actor: BoardToken;
  target: BoardToken;
  mine: Fighter;
  theirs: Fighter;
  isCopy: boolean;
  armorClass: number | undefined;
};

function targetOf(
  { state, member, role }: ActContext,
  targetId: string,
): { ok: true; target: BoardToken } | { ok: false; error: 'target_not_found' | 'invalid_target' } {
  const target = state.board.tokens.find(({ id }) => id === targetId);
  if (!target || (role === 'player' && !isShownToPlayers(target))) {
    return { ok: false, error: 'target_not_found' };
  }
  return target.id === member.token.id || !canFight(target)
    ? { ok: false, error: 'invalid_target' }
    : { ok: true, target };
}

async function duelOf(ctx: ActContext, target: BoardToken): Promise<Duel> {
  const { board } = ctx.state;
  const actor = ctx.member.token;
  const original = board.tokens.find(({ id }) => id === target.copyOf);
  const involved = [actor, target, ...(original ? [original] : [])];
  const fighters = await ctx.fighters.of(board, [
    ...new Map(involved.map((token) => [token.id, token])).values(),
  ]);
  const theirs = fighters.get(target.id) as Fighter;
  const isCopy = target.copyOf !== null;
  const judged = isCopy ? original && (fighters.get(original.id) as Fighter) : theirs;
  return {
    actor,
    target,
    mine: fighters.get(actor.id) as Fighter,
    theirs,
    isCopy,
    armorClass: judged?.armorClass,
  };
}

function aim(
  { state, member, policy }: ActContext,
  { actor, target, mine }: Duel,
  attack: Attack,
  economy: AskedAttack['economy'],
):
  | { ok: true; reach: Reach; mode: AttackMode; attacksLeft: number }
  | {
      ok: false;
      error: Exclude<ReturnType<typeof leftOf>, 'ok'> | 'out_of_range' | 'no_line_of_sight';
    } {
  const { board, combat } = state;
  const stance = {
    conditions: actor.conditions,
    exhaustion: actor.exhaustion,
    dodging: member.row.dodging,
    reckless: member.row.marks.includes('reckless'),
  };
  const allowance = policy.allowance(
    { speedFeet: actor.speedFeet, attacksPerAction: mine.attacksPerAction },
    stance,
  );
  const left = leftOf(economy, member.row, allowance);
  if (left !== 'ok') return { ok: false, error: left };

  const feet = distanceFeet(board.map, actor, target);
  const reach = reachOf(attack, feet);
  if (!reach) return { ok: false, error: 'out_of_range' };
  if (!clearLine(board.map, actor, target)) return { ok: false, error: 'no_line_of_sight' };

  const targetRow = combat.combatants.find(({ tokenId }) => tokenId === target.id);
  const mode = policy.attackMode(
    stance,
    {
      conditions: target.conditions,
      exhaustion: target.exhaustion,
      dodging: targetRow?.dodging ?? false,
      reckless: targetRow?.marks.includes('reckless') ?? false,
    },
    {
      distanceFeet: feet,
      ranged: reach.ranged,
      byStrength: attack.byStrength,
      longRange: reach.longRange,
      favoured: attack.favoured,
      hostileAdjacent: hostileNearby(board.map, actor, board.tokens, policy),
    },
  );
  const attacksLeft =
    economy === 'action' ? allowance.attacksPerAction - member.row.attacksMade - 1 : 0;
  return { ok: true, reach, mode, attacksLeft };
}

/** Needs advantage, or an ally beside the target and no disadvantage. */
function sneakOf(
  { state, member, policy }: ActContext,
  { actor, target, mine }: Duel,
  attack: Attack,
  mode: AttackMode['mode'],
  economy: AskedAttack['economy'],
): Attack['damage'] {
  const [first] = attack.damage;
  const spent = economy !== 'reaction' && member.row.marks.includes('sneak-attack');
  if (!mine.sneakAttack || !attack.sneaky || !first || spent || mode === 'disadvantage') return [];
  const others = state.board.tokens.filter(({ id }) => id !== actor.id);
  return mode === 'advantage' || hostileNearby(state.board.map, target, others, policy)
    ? [{ dice: mine.sneakAttack, damageTypeId: first.damageTypeId }]
    : [];
}

const curseOn = ({ mine: { curse }, target }: Duel): Attack['damage'] =>
  curse?.targetIds.includes(target.id) ? [curse.damage] : [];

type Dealt = { roll: CombatRoll; damageTypeId: string; amount: number };

/** A roll with the dice that its highest ones add. */
async function exploded(
  roll: CombatRoll,
  most: number,
  more: (spec: string) => ReturnType<ActContext['roll']>,
): ReturnType<ActContext['roll']> {
  const die = Number(/d(\d+)/.exec(roll.spec)?.[1]);
  let { total, faces } = roll;
  let left = most;
  for (;;) {
    const added = Math.min(left, faces?.filter((face) => face === die).length ?? 0);
    if (added <= 0) return { ok: true, roll: { ...roll, total } };
    const rolled = await more(`${added}d${die}`);
    if (!rolled.ok) return rolled;
    total += rolled.roll.total;
    faces = rolled.roll.faces;
    left -= added;
  }
}

/** Of the first part, and none when nothing landed. */
const hasTwins = ([first]: readonly Dealt[]): boolean => {
  const faces = first?.roll.faces;
  return faces !== undefined && new Set(faces).size < faces.length;
};

/** Each part with its own roll, after the target's defences. */
async function rollDamage(
  ctx: ActContext,
  { actor, theirs }: Duel,
  damage: Attack['damage'],
  crit: boolean,
  { explodes = 0 }: Pick<Attack, 'explodes'>,
): Promise<{ ok: true; dealt: Dealt[] } | { ok: false; error: CombatRollFailure }> {
  const name = groupNameOf([actor]);
  const landing = damage.filter(
    ({ against }) => against === undefined || against === theirs.creatureTypeId,
  );
  const rolling = (spec: string) =>
    ctx.roll({
      spec,
      purpose: name === null ? 'Daño' : `Daño de ${name}`,
      visibility: groupSees([actor]) ? 'public' : 'gm',
    });
  const dealt: Dealt[] = [];
  for (const [index, { dice, damageTypeId }] of landing.entries()) {
    let rolled = isFixedDamage(dice)
      ? {
          ok: true as const,
          roll: { id: await ctx.nextId(), spec: dice, total: Number(dice), natural: 0 },
        }
      : await rolling(crit ? criticalDamage(dice) : dice);
    if (!rolled.ok) return rolled;
    if (index === 0) {
      rolled = await exploded(rolled.roll, explodes, rolling);
      if (!rolled.ok) return rolled;
    }
    const { roll } = rolled;
    const amount = lostBy(ctx.policy, theirs, damageTypeId, Math.max(0, roll.total));
    dealt.push({ roll, damageTypeId, amount });
  }
  return { ok: true, dealt };
}

type Strike = {
  toHit: CombatRoll;
  outcome: AttackResult['outcome'];
  dealt: readonly Dealt[];
  harm: Hurt | null;
};

async function strikeLines(
  ctx: ActContext,
  { actor, target, isCopy, armorClass }: Duel,
  attack: Attack,
  { ranged }: Reach,
  { toHit, outcome, dealt, harm }: Strike,
): Promise<CombatEvent[]> {
  const [first, ...more] = dealt;
  const events = await attackLines(
    ctx.actor,
    {
      roll: toHit,
      label: attack.name,
      range: ranged ? 'ranged' : 'melee',
      against: armorClass ?? null,
      outcome,
      damage: first
        ? { roll: { ...first.roll, total: first.amount }, damageTypeId: first.damageTypeId }
        : null,
      damageTypeId: attack.damage[0]?.damageTypeId ?? null,
      groupKnowsResult: !isCopy || outcome === 'miss',
    },
    actor,
    target,
    ctx.nextId,
  );
  for (const { damageTypeId, amount } of more) {
    const effect = { what: 'damage', amount, damageTypeId } as const;
    events.push(...(await effectLines(ctx.actor, effect, target, actor, ctx.nextId)));
  }
  if (harm) events.push(...(await fallLines(ctx.actor, harm, target, actor, ctx.nextId)));
  return events;
}

const totalOf = (dealt: readonly Dealt[]) => dealt.reduce((sum, { amount }) => sum + amount, 0);

/** Nothing that would tell a copy, and a foe's armour class only to the game master. */
function toldOf(
  { role }: ActContext,
  { target, isCopy, armorClass }: Duel,
  { toHit, outcome, dealt, harm }: Strike,
): AttackResult {
  const told = role === 'gm' || !isCopy || outcome === 'miss';
  const against = told && (role === 'gm' || target.side === 'party') ? armorClass : undefined;
  return {
    total: toHit.total,
    natural: toHit.natural,
    outcome: told ? outcome : null,
    ...(against === undefined ? {} : { against }),
    ...(dealt.length > 0 ? { damage: totalOf(dealt) } : {}),
    ...(harm?.fell ? { fell: harm.fell } : {}),
  };
}

const NO_DAMAGE = { ok: true, dealt: [] } as const;
const OUTCOMES = { critical: 'crit', hit: 'hit', miss: 'miss' } as const;

/** A copy is rolled against its original's armour class and takes no damage. */
export async function planAttack(
  ctx: ActContext,
  act: AskedAttack,
): Promise<PlanReply<AttackResult>> {
  const { policy } = ctx;
  if ('custom' in act.source && !mayMakeUp(ctx)) return { ok: false, error: 'forbidden' };
  const chosen = targetOf(ctx, act.targetId);
  if (!chosen.ok) return chosen;
  const duel = await duelOf(ctx, chosen.target);
  const { actor, target, armorClass } = duel;
  const attack = chosenAttack(act.source, duel.mine);
  if (!attack) return { ok: false, error: 'unknown_attack' };
  const aimed = aim(ctx, duel, attack, act.economy);
  if (!aimed.ok) return aimed;
  const { reach, mode, attacksLeft } = aimed;

  const name = groupNameOf([actor]);
  const rolled = await rollD20(ctx.roll, duel.mine, {
    mode: mode.mode,
    modifier: attack.bonus + mode.penalty,
    purpose: name === null ? 'Ataque' : `Ataque de ${name}`,
    visibility: groupSees([actor]) ? 'public' : 'gm',
  });
  if (!rolled.ok) return rolled;
  const toHit = rolled.roll;
  const outcome =
    armorClass === undefined
      ? null
      : OUTCOMES[policy.attackOutcome(toHit.natural, toHit.total, armorClass, mode.autoCrit)];
  const crit = outcome === 'crit';
  const lands = (outcome === 'hit' || crit) && !duel.isCopy;
  const sneak = lands ? sneakOf(ctx, duel, attack, mode.mode, act.economy) : [];
  const damage = lands
    ? await rollDamage(ctx, duel, [...attack.damage, ...sneak, ...curseOn(duel)], crit, attack)
    : NO_DAMAGE;
  if (!damage.ok) return damage;

  const { dealt } = damage;
  const harm = harmTo(policy, target, duel.theirs, totalOf(dealt), crit);
  const strike = { toHit, outcome, dealt, harm };
  const marks: TurnMark[] = sneak.length > 0 ? ['sneak-attack'] : [];
  const byWeapon = 'weaponId' in act.source;
  const byHand = byWeapon && !reach.ranged;
  if (byWeapon && totalOf(dealt) > 0) {
    marks.push(hitMark(target.id), ...(byHand ? (['melee'] as const) : []));
    if (byHand && crit) marks.push('crit');
  }
  return {
    ok: true,
    plan: {
      tokens: harm ? [harm.token] : [],
      sheets: harm?.sheet ? [harm.sheet] : [],
      spent: [
        {
          ...spentOn(act.economy, actor.id),
          ...(act.economy !== 'reaction' && { marks }),
        },
      ],
      events: await strikeLines(ctx, duel, attack, reach, strike),
      result: {
        ...toldOf(ctx, duel, strike),
        ...(attack.leaps && hasTwins(dealt) && { twins: true as const }),
        ...(attacksLeft > 0 && { attacksLeft }),
      },
    },
  };
}

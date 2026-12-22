// Generated from src/server/combat/attackPlan.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { isShownToPlayers } from '../../domain/board/BoardToken.ts';
import { canFight } from '../../domain/board/vitalStatus.ts';
import { isFixedDamage } from '../../domain/dice/plainDamage.ts';
import type { Defences } from '../../domain/mechanics/CombatPolicy.ts';
import type { AttackAct, CustomAttack } from './actBody.ts';
import type { ActContext, PlanReply } from './actContext.ts';
import { attackSpec, criticalDamage } from './attackDice.ts';
import { type AttackFacts, attackLines, effectLines, groupNameOf, groupSees } from './combatLog.ts';
import { type Fall, hurt } from './damage.ts';
import { leftOf, spentOn } from './economy.ts';
import type { CombatEvent, Fighter, FighterAttack } from './ports.ts';
import { clearLine, distanceFeet, hostileNearby } from './reach.ts';

/** What an attack came to, as the person who made it is told. */
export type AttackResult = {
  total: number;
  natural: number;
  /** Null when it could not be judged: a creature with no armour class, or a copy of one. */
  outcome: 'hit' | 'miss' | 'crit' | null;
  /** The armour class it was rolled against; a player is told that of the party only. */
  against?: number;
  /** What the target lost after its defences, when the attack did damage. */
  damage?: number;
  fell?: Fall;
};

/** A custom ranged attack reaches as far as the map does, which is less than this. */
const CUSTOM_RANGE_FEET = 1000;
const CUSTOM_REACH_FEET = 5;

const NO_DEFENCES: Defences = { immunities: [], resistances: [], vulnerabilities: [] };

type Attack = Omit<FighterAttack, 'source' | 'id'>;

const customAttack = ({ bonus, damage, damageTypeId, range }: CustomAttack): Attack => ({
  name: 'Ataque',
  bonus,
  reachFeet: range === 'melee' ? CUSTOM_REACH_FEET : null,
  normalFeet: range === 'ranged' ? CUSTOM_RANGE_FEET : null,
  longFeet: null,
  damage: [{ dice: damage, damageTypeId }],
});

function chosenAttack(source: AttackAct['source'], fighter: Fighter): Attack | null {
  if ('custom' in source) return customAttack(source.custom);
  const [kind, id] =
    'entry' in source ? (['entry', source.entry] as const) : (['weapon', source.weaponId] as const);
  return fighter.attacks?.find((one) => one.source === kind && one.id === id) ?? null;
}

type Reach = { ranged: boolean; longRange: boolean };

/** How the attack reaches a target `feet` away: with its reach when it is that near, else at range, or not at all. */
function reachOf(attack: Attack, feet: number): Reach | null {
  if (attack.reachFeet !== null && feet <= attack.reachFeet) {
    return { ranged: false, longRange: false };
  }
  if (attack.normalFeet === null || feet > (attack.longFeet ?? attack.normalFeet)) return null;
  return { ranged: true, longRange: feet > attack.normalFeet };
}

/**
 * The attack of a creature of the turn on another: the roll to hit, the damage of a hit and what it does to the
 * target, ready to be written once; nothing is written here. A player may attack only what the group is shown, and
 * is told nothing of what it is not, nor of a foe's armour class. A target with no armour class is rolled at and not
 * judged, and so is a copy of a creature, which is rolled against the armour class of the creature it copies and
 * takes no damage.
 */
export async function planAttack(
  ctx: ActContext,
  act: Omit<AttackAct, 'kind'>,
): Promise<PlanReply<AttackResult>> {
  const { state, member, policy, role } = ctx;
  const { board, combat } = state;
  const { token: actor, row } = member;
  if ('custom' in act.source && role !== 'gm') return { ok: false, error: 'forbidden' };

  const target = board.tokens.find(({ id }) => id === act.targetId);
  if (!target || (role === 'player' && !isShownToPlayers(target))) {
    return { ok: false, error: 'target_not_found' };
  }
  if (target.id === actor.id || !canFight(target)) {
    return { ok: false, error: 'invalid_target' };
  }
  const original = board.tokens.find(({ id }) => id === target.copyOf);
  const involved = [actor, target, ...(original ? [original] : [])];
  const fighters = await ctx.fighters.of(board.profileId, [
    ...new Map(involved.map((token) => [token.id, token])).values(),
  ]);
  const mine = fighters.get(actor.id) as Fighter;
  const theirs = fighters.get(target.id) as Fighter;
  const isCopy = target.copyOf !== null;
  const armorClass = isCopy
    ? original && (fighters.get(original.id) as Fighter).armorClass
    : theirs.armorClass;

  const attack = chosenAttack(act.source, mine);
  if (!attack) return { ok: false, error: 'unknown_attack' };
  const allowance = policy.allowance(
    { speedFeet: actor.speedFeet, attacksPerAction: mine.attacksPerAction },
    { conditions: actor.conditions, exhaustion: actor.exhaustion, dodging: row.dodging },
  );
  const economy = leftOf(act.economy, row, allowance);
  if (economy !== 'ok') return { ok: false, error: economy };

  const feet = distanceFeet(board.map, actor, target);
  const reach = reachOf(attack, feet);
  if (!reach) return { ok: false, error: 'out_of_range' };
  if (!clearLine(board.map, actor, target)) return { ok: false, error: 'no_line_of_sight' };

  const targetRow = combat.combatants.find(({ tokenId }) => tokenId === target.id);
  const { mode, autoCrit, penalty } = policy.attackMode(
    { conditions: actor.conditions, exhaustion: actor.exhaustion, dodging: row.dodging },
    {
      conditions: target.conditions,
      exhaustion: target.exhaustion,
      dodging: targetRow?.dodging ?? false,
    },
    {
      distanceFeet: feet,
      ranged: reach.ranged,
      longRange: reach.longRange,
      hostileAdjacent: hostileNearby(board.map, actor, board.tokens, policy),
    },
  );

  const name = groupNameOf([actor]);
  const visibility = groupSees([actor]) ? 'public' : 'gm';
  const rolled = await ctx.roll({
    spec: attackSpec(mode, attack.bonus + penalty),
    purpose: name === null ? 'Ataque' : `Ataque de ${name}`,
    visibility,
  });
  if (!rolled.ok) return rolled;
  const toHit = rolled.roll;
  const verdict =
    armorClass === undefined
      ? null
      : policy.attackOutcome(toHit.natural, toHit.total, armorClass, autoCrit);
  const crit = verdict === 'critical';
  const outcome = verdict === null ? null : crit ? 'crit' : verdict === 'hit' ? 'hit' : 'miss';

  const dealt: { roll: AttackFacts['roll']; damageTypeId: string; amount: number }[] = [];
  if ((verdict === 'hit' || crit) && !isCopy) {
    const landing = attack.damage.filter(
      ({ against }) => against === undefined || against === theirs.creatureTypeId,
    );
    for (const { dice, damageTypeId } of landing) {
      const damageRoll = isFixedDamage(dice)
        ? {
            ok: true as const,
            roll: { id: await ctx.nextId(), spec: dice, total: Number(dice), natural: 0 },
          }
        : await ctx.roll({
            spec: crit ? criticalDamage(dice) : dice,
            purpose: name === null ? 'Daño' : `Daño de ${name}`,
            visibility,
          });
      if (!damageRoll.ok) return damageRoll;
      const { roll } = damageRoll;
      const amount = policy.afterDefences(
        Math.max(0, roll.total),
        damageTypeId,
        theirs.defences ?? NO_DEFENCES,
      );
      dealt.push({ roll, damageTypeId, amount });
    }
  }
  const amount = dealt.reduce((sum, one) => sum + one.amount, 0);
  const harm =
    amount > 0 && target.hpCurrent !== null
      ? hurt(policy, target, amount, { crit, temporaryHitPoints: theirs.temporaryHitPoints ?? 0 })
      : null;

  const [first, ...more] = dealt;
  const events: CombatEvent[] = await attackLines(
    ctx.actor,
    {
      roll: toHit,
      label: attack.name,
      range: reach.ranged ? 'ranged' : 'melee',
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
  const then = async (effect: Parameters<typeof effectLines>[1]) =>
    events.push(...(await effectLines(ctx.actor, effect, target, actor, ctx.nextId)));
  for (const { damageTypeId, amount: lost } of more) {
    await then({ what: 'damage', amount: lost, damageTypeId });
  }
  if (harm?.fell) await then({ what: harm.fell });
  if (harm?.fainted) await then({ what: 'condition_on', conditionId: 'unconscious' });

  const told = role === 'gm' || !isCopy || outcome === 'miss';
  const against = told && (role === 'gm' || target.side === 'party') ? armorClass : undefined;
  return {
    ok: true,
    plan: {
      tokens: harm ? [harm.token] : [],
      sheets: harm?.sheet ? [harm.sheet] : [],
      spent: [spentOn(act.economy, actor.id)],
      events,
      result: {
        total: toHit.total,
        natural: toHit.natural,
        outcome: told ? outcome : null,
        ...(against === undefined ? {} : { against }),
        ...(dealt.length > 0 ? { damage: amount } : {}),
        ...(harm?.fell ? { fell: harm.fell } : {}),
      },
    },
  };
}

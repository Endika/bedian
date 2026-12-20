// Generated from src/server/rest/journey.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { DayCost, Diner, NeedsRules, Surroundings } from '../../domain/mechanics/NeedsPolicy.ts';
import type { RestPolicy, Sleeper } from '../../domain/mechanics/RestPolicy.ts';
import type { CombatRollFailure } from '../combat/combatRoller.ts';
import {
  dayEnded,
  died,
  dinersOf,
  fateOfNight,
  NO_WEAR,
  type Settled,
  type Sleepless,
  settle,
  sleeplessEnd,
  sleeplessModifier,
  slept,
  takesOf,
} from './needsPlan.ts';
import type { NeedsWear } from './ports.ts';
import type { Readable, Rested } from './restPlan.ts';
import type { TableNeeds, TableSleep } from './restTable.ts';

/** The nights a trip closes: with a long rest each, or with none. */
export type Trip = { kind: 'long' | 'sleepless'; nights: number };

export type Rolled<T> = { ok: true; total: T } | { ok: false; error: CombatRollFailure };

/** The dice of a night, rolled by whoever asks: the server rolls them, a preview does not. `night` counts from 0. */
export type Rolls = {
  /** The roll of the saving throw the day asks of somebody, with what it adds to the roll. */
  save(member: Readable, modifier: number, night: number): Promise<Rolled<number>>;
  /** The roll of the saving throw that a night without sleep asks of somebody, with what it adds to the roll. */
  sleepless(member: Readable, modifier: number, night: number): Promise<Rolled<number>>;
  /** What the rules roll for somebody who rests, given the dice. */
  rest(member: Readable, spec: string, night: number): Promise<Rolled<number>>;
};

export type TravelInput = {
  policy: RestPolicy;
  needs: TableNeeds | null;
  /** The rules of sleep when the table asks a save for each night without a long rest. */
  sleep: TableSleep | null;
  members: readonly Readable[];
  surroundings: Surroundings;
  trip: Trip;
  /** Whether the game master accepts that somebody dies of hunger, thirst or lack of sleep. */
  confirmDeaths: boolean;
  rolls: Rolls;
};

/** The night a trip stopped before, because somebody would die or might in it, and who. */
export type Risk = { night: number; characterIds: readonly string[] };

export type Travel = {
  /** The nights it closed, which are fewer than asked when it stopped at a risk or somebody died. */
  nights: number;
  risk: Risk | null;
  /** Each member as the trip leaves it: what it was and what it is. */
  rested: Rested[];
  /** What each night closed cost the group, when the table counts food and water. */
  costs: DayCost[];
  /** What leaves each member's equipment, over every night. */
  takes: Map<string, Record<string, number>>;
};

/** What the group eats and drinks in a day, under the rules of the table, and what each had counted before it. */
type Meal = Pick<TableNeeds, 'rules' | 'wear'> & { diners: Diner[]; cost: DayCost };

/** What a day of food and water cost the group, how it left each member and what goes from whose equipment. */
type Ended = {
  rules: NeedsRules;
  cost: DayCost;
  days: Settled[];
  takes: ReturnType<typeof takesOf>;
};

/** A creature's day of food and water, and the rules it was made under. */
type Night = { day: Settled; rules: NeedsRules };

const SPENT = 'up' as const;

/** The rolls of a preview: every save passes and no dice are rolled. */
export const unrolled: Rolls = {
  save: async () => ({ ok: true, total: Number.POSITIVE_INFINITY }),
  sleepless: async () => ({ ok: true, total: Number.POSITIVE_INFINITY }),
  rest: async () => ({ ok: true, total: 0 }),
};

/** What the game master corrected holds for the first night only. */
const surroundingsOf = (surroundings: Surroundings, night: number): Surroundings =>
  night === 0 ? surroundings : { ...surroundings, corrections: {} };

/** The member after one night: what it is now, and what it carries once the rations that were taken from it are gone. */
function carried(
  member: Readable,
  after: Sleeper,
  took: Readonly<Record<string, number>> = {},
): Readable {
  const items = { ...member.sheet.items };
  for (const [item, count] of Object.entries(took)) items[item] = (items[item] as number) - count;
  return {
    ...member,
    // Whoever the night got up from the ground is up for the next.
    sleeper: { ...after, status: after.hitPoints > 0 ? SPENT : after.status },
    sheet: { ...member.sheet, items },
  };
}

/** The creature after the night: its day of food and water over and, when it sleeps, its rest. */
async function sleep(
  policy: RestPolicy,
  kind: Trip['kind'],
  member: Readable,
  night: Night | null,
  tired: Sleepless | null,
  roll: (spec: string) => Promise<Rolled<number>>,
): Promise<Rolled<Sleeper>> {
  if (night?.day.dies) return { ok: true, total: died(member.sleeper, night.day.state) };
  const start = night === null ? member.sleeper : dayEnded(member.sleeper, night.day.state);
  if (tired !== null) {
    return {
      ok: true,
      total: tired.dies ? died(start, tired) : { ...start, exhaustion: tired.exhaustion },
    };
  }
  if (kind === 'sleepless') return { ok: true, total: start };
  const spec = policy.longRestRoll(start);
  const rolled = spec === null ? null : await roll(spec);
  if (rolled !== null && !rolled.ok) return rolled;
  const after = policy.afterLongRest(start, rolled?.total ?? null);
  return { ok: true, total: night === null ? after : slept(night.rules, night.day.state, after) };
}

function mealOf(
  { rules, wear }: Pick<TableNeeds, 'rules' | 'wear'>,
  members: readonly Readable[],
  surroundings: Surroundings,
): Meal {
  const diners = dinersOf(rules, members, wear);
  return { rules, wear, diners, cost: rules.dayCost(diners, surroundings) };
}

/** How each of the members ends the day of food and water: the saves it asks rolled, and what is left of each. */
async function settleDay(
  rolls: Rolls,
  { rules, wear, diners, cost }: Meal,
  members: readonly Readable[],
  waterNear: boolean,
  night: number,
): Promise<Rolled<Ended>> {
  const days: Settled[] = [];
  for (const [index, member] of members.entries()) {
    const each = cost.diners[index] as DayCost['diners'][number];
    let total: number | null = null;
    if (each.save !== null) {
      const bonus = member.sheet.saveBonuses[each.save.abilityId] ?? 0;
      const modifier = rules.saveModifier((diners[index] as Diner).state, bonus);
      const rolled = await rolls.save(member, modifier, night);
      if (!rolled.ok) return rolled;
      total = rolled.total;
    }
    days.push(settle(rules, each, wear.get(member.characterId) ?? NO_WEAR, waterNear, total));
  }
  return { ok: true, total: { rules, cost, days, takes: takesOf(rules, cost) } };
}

/** How a night without sleep ends for a creature that is still alive: the save it asks rolled, and what is left of it. */
async function endSleepless(
  rolls: Rolls,
  rules: NeedsRules,
  member: Readable,
  night: Night | null,
  nightsBefore: number,
  index: number,
): Promise<Rolled<Sleepless>> {
  const exhaustion = night === null ? member.sleeper.exhaustion : night.day.state.exhaustion;
  const save = rules.sleeplessSave(nightsBefore);
  const bonus = member.sheet.saveBonuses[save.abilityId] ?? 0;
  const rolled = await rolls.sleepless(member, sleeplessModifier(rules, exhaustion, bonus), index);
  return rolled.ok
    ? { ok: true, total: sleeplessEnd(rules, exhaustion, save, rolled.total) }
    : rolled;
}

/** The sum of what leaves each member's equipment, night after night. */
function addTakes(
  all: Map<string, Record<string, number>>,
  night: ReadonlyMap<string, Readonly<Record<string, number>>>,
): void {
  for (const [fromId, items] of night) {
    const mine = all.get(fromId) ?? {};
    for (const [item, count] of Object.entries(items)) mine[item] = (mine[item] ?? 0) + count;
    all.set(fromId, mine);
  }
}

/**
 * Closes the nights of a trip one after another, each on what the one before left: the rations and waterskins that
 * went, the hunger and thirst that stayed, the exhaustion and the hit points. Nothing is written. It stops before the
 * night in which somebody would die or might, unless the game master accepted it, and after the night in which
 * somebody does. The same dice are rolled for the same night of the same person, so doing it again meets them.
 */
export async function travel(
  input: TravelInput,
): Promise<{ ok: true; travel: Travel } | { ok: false; error: CombatRollFailure }> {
  const { policy, needs, sleep: asking, trip, rolls } = input;
  const sleepRules = trip.kind === 'sleepless' ? (asking?.rules ?? null) : null;
  let members = [...input.members];
  let wear: ReadonlyMap<string, NeedsWear> = needs?.wear ?? new Map();
  const streaks = new Map(asking?.nights);
  const rested = new Map<string, Rested>(
    members.map((member) => [member.characterId, { member, after: member.sleeper }]),
  );
  const costs: DayCost[] = [];
  const takes = new Map<string, Record<string, number>>();
  let nights = 0;
  let risk: Risk | null = null;

  while (nights < trip.nights) {
    const surroundings = surroundingsOf(input.surroundings, nights);
    const meal =
      needs === null ? null : mealOf({ rules: needs.rules, wear }, members, surroundings);
    const endangered = members.filter(
      (member, index) =>
        fateOfNight(sleepRules, meal?.cost.diners[index] ?? null, member.sleeper.exhaustion) !==
        'survives',
    );
    if (endangered.length > 0 && !input.confirmDeaths) {
      risk = { night: nights, characterIds: endangered.map(({ characterId }) => characterId) };
      break;
    }
    const settled =
      meal === null ? null : await settleDay(rolls, meal, members, surroundings.waterNear, nights);
    if (settled !== null && !settled.ok) return settled;
    const ended = settled?.total ?? null;

    const next: Readable[] = [];
    let somebodyDied = ended?.days.some(({ dies }) => dies) ?? false;
    for (const [index, member] of members.entries()) {
      const night =
        ended === null ? null : { day: ended.days[index] as Settled, rules: ended.rules };
      const tired =
        sleepRules === null || night?.day.dies
          ? null
          : await endSleepless(
              rolls,
              sleepRules,
              member,
              night,
              streaks.get(member.characterId) ?? 0,
              nights,
            );
      if (tired !== null && !tired.ok) return tired;
      const sleepless = tired?.total ?? null;
      const rolledRest = await sleep(policy, trip.kind, member, night, sleepless, (spec) =>
        rolls.rest(member, spec, nights),
      );
      if (!rolledRest.ok) return rolledRest;
      if (sleepless?.dies) somebodyDied = true;
      if (asking !== null) {
        streaks.set(
          member.characterId,
          trip.kind === 'long' ? 0 : (streaks.get(member.characterId) ?? 0) + 1,
        );
      }
      const { member: original } = rested.get(member.characterId) as Rested;
      rested.set(member.characterId, {
        member: original,
        after: rolledRest.total,
        ...(night === null ? {} : { day: night.day }),
        ...(sleepless === null ? {} : { sleepless }),
        ...(asking === null ? {} : { sleeplessNights: streaks.get(member.characterId) as number }),
      });
      next.push(carried(member, rolledRest.total, ended?.takes.get(member.characterId)));
    }

    if (ended !== null) {
      costs.push(ended.cost);
      addTakes(takes, ended.takes);
      wear = new Map([
        ...wear,
        ...ended.days.map(
          (day, index) => [(members[index] as Readable).characterId, day.wear] as const,
        ),
      ]);
    }
    members = next;
    nights += 1;
    if (somebodyDied) break;
  }
  return { ok: true, travel: { nights, risk, rested: [...rested.values()], costs, takes } };
}

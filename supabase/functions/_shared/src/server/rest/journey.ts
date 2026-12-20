// Generated from src/server/rest/journey.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { DayCost, Diner, NeedsRules, Surroundings } from '../../domain/mechanics/NeedsPolicy.ts';
import type { RestPolicy, Sleeper } from '../../domain/mechanics/RestPolicy.ts';
import type { CombatRollFailure } from '../combat/combatRoller.ts';
import {
  dayEnded,
  deadly,
  died,
  dinersOf,
  NO_WEAR,
  type Settled,
  settle,
  slept,
  takesOf,
} from './needsPlan.ts';
import type { NeedsWear } from './ports.ts';
import type { Readable, Rested } from './restPlan.ts';
import type { TableNeeds } from './restTable.ts';

/** The nights a trip closes: with a long rest each, or with none. */
export type Trip = { kind: 'long' | 'sleepless'; nights: number };

export type Rolled<T> = { ok: true; total: T } | { ok: false; error: CombatRollFailure };

/** The dice of a night, rolled by whoever asks: the server rolls them, a preview does not. `night` counts from 0. */
export type Rolls = {
  /** The roll of the saving throw the day asks of somebody, with what it adds to the roll. */
  save(member: Readable, modifier: number, night: number): Promise<Rolled<number>>;
  /** What the rules roll for somebody who rests, given the dice. */
  rest(member: Readable, spec: string, night: number): Promise<Rolled<number>>;
};

export type TravelInput = {
  policy: RestPolicy;
  needs: TableNeeds | null;
  members: readonly Readable[];
  surroundings: Surroundings;
  trip: Trip;
  /** Whether the game master accepts that somebody dies of hunger or thirst. */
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
  roll: (spec: string) => Promise<Rolled<number>>,
): Promise<Rolled<Sleeper>> {
  if (night?.day.dies) return { ok: true, total: died(member.sleeper, night.day.state) };
  const start = night === null ? member.sleeper : dayEnded(member.sleeper, night.day.state);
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
  const { policy, needs, trip, rolls } = input;
  let members = [...input.members];
  let wear: ReadonlyMap<string, NeedsWear> = needs?.wear ?? new Map();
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
    if (meal !== null && deadly(meal.cost) && !input.confirmDeaths) {
      risk = {
        night: nights,
        characterIds: meal.cost.diners
          .filter(({ fate }) => fate !== 'survives')
          .map(({ id }) => id),
      };
      break;
    }
    const settled =
      meal === null ? null : await settleDay(rolls, meal, members, surroundings.waterNear, nights);
    if (settled !== null && !settled.ok) return settled;
    const ended = settled?.total ?? null;

    const next: Readable[] = [];
    for (const [index, member] of members.entries()) {
      const night =
        ended === null ? null : { day: ended.days[index] as Settled, rules: ended.rules };
      const rolled = await sleep(policy, trip.kind, member, night, (spec) =>
        rolls.rest(member, spec, nights),
      );
      if (!rolled.ok) return rolled;
      const { member: original } = rested.get(member.characterId) as Rested;
      rested.set(member.characterId, {
        member: original,
        after: rolled.total,
        ...(night === null ? {} : { day: night.day }),
      });
      next.push(carried(member, rolled.total, ended?.takes.get(member.characterId)));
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
    if (ended?.days.some(({ dies }) => dies)) break;
  }
  return { ok: true, travel: { nights, risk, rested: [...rested.values()], costs, takes } };
}

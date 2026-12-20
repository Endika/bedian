// Generated from src/server/rest/needsPlan.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type {
  DayCost,
  Diner,
  DinerCost,
  Fate,
  NeedSave,
  NeedState,
  NeedsRules,
  Share,
} from '../../domain/mechanics/NeedsPolicy.ts';
import type { RestPolicy, Sleeper } from '../../domain/mechanics/RestPolicy.ts';
import type { NeedsWear, RestEventBody, RestedLine, RestSheet } from './ports.ts';

/** Who eats and drinks at the table: a character with its place on the boards and what it carries. */
export type Eater = {
  characterId: string;
  placed: readonly { boardId: string }[];
  sleeper: Pick<Sleeper, 'exhaustion'>;
  sheet: Pick<RestSheet, 'items'>;
};

/** What a character that has never been hungry has of it. */
export const NO_WEAR: NeedsWear = {
  daysWithoutFood: 0,
  hungerLevels: 0,
  thirstLevels: 0,
  emptyWaterskins: 0,
};

/** What a creature carries to eat and drink: its rations, its waterskins and how many of them are full. */
const stockOf = (rules: NeedsRules, { items }: Eater['sheet'], worn: NeedsWear) => {
  const waterskins = items[rules.waterskinItemId] ?? 0;
  return {
    rations: items[rules.rationItemId] ?? 0,
    waterskins,
    fullWaterskins: Math.max(0, waterskins - worn.emptyWaterskins),
  };
};

/** The people of the table as the rules see them eat: what they carry, which boards they share and how they stand. */
export const dinersOf = (
  rules: NeedsRules,
  eaters: readonly Eater[],
  wear: ReadonlyMap<string, NeedsWear>,
): Diner[] =>
  eaters.map(({ characterId, placed, sleeper, sheet }) => {
    const worn = wear.get(characterId) ?? NO_WEAR;
    const { rations, fullWaterskins } = stockOf(rules, sheet, worn);
    return {
      id: characterId,
      boards: placed.map(({ boardId }) => boardId),
      state: {
        exhaustion: sleeper.exhaustion,
        daysWithoutFood: worn.daysWithoutFood,
        hungerLevels: worn.hungerLevels,
        thirstLevels: worn.thirstLevels,
      },
      rations,
      fullWaterskins,
    };
  });

/** What a person is told of what their character carries and what hunger and thirst hold of it. */
export type NeedsView = {
  rations: number;
  waterskins: { full: number; total: number };
  daysWithoutFood: number;
  hungerLevels: number;
  thirstLevels: number;
};

export function needsViewOf(
  rules: NeedsRules,
  sheet: Eater['sheet'],
  wear: NeedsWear | undefined,
): NeedsView {
  const worn = wear ?? NO_WEAR;
  const { rations, waterskins, fullWaterskins } = stockOf(rules, sheet, worn);
  return {
    rations,
    waterskins: { full: fullWaterskins, total: waterskins },
    daysWithoutFood: worn.daysWithoutFood,
    hungerLevels: worn.hungerLevels,
    thirstLevels: worn.thirstLevels,
  };
}

/** How a creature's day ended: what it cost, what it is left with and what has to be written for it. */
export type Settled = {
  cost: DinerCost;
  /** The roll of its saving throw, when the day asked for one. */
  save: { total: number; dc: number } | null;
  state: NeedState;
  /** What it counts of hunger and thirst once the day is over. */
  wear: NeedsWear;
  /** Whether what is left of it is dead. */
  dies: boolean;
};

/** The end of a day for one creature, given what it rolled for the save the day asked it, if it did. */
export function settle(
  rules: NeedsRules,
  cost: DinerCost,
  before: NeedsWear,
  waterNear: boolean,
  total: number | null,
): Settled {
  const save = cost.save === null ? null : { total: total as number, dc: cost.save.dc };
  const state = save === null || save.total >= save.dc ? cost.ifPassed : cost.ifFailed;
  return {
    cost,
    save,
    state,
    wear: {
      daysWithoutFood: state.daysWithoutFood,
      hungerLevels: state.hungerLevels,
      thirstLevels: state.thirstLevels,
      emptyWaterskins: waterNear ? 0 : before.emptyWaterskins + cost.waterskins,
    },
    dies: rules.isFatal(state),
  };
}

/** What each one lends of the equipment of the others for the day, by who it is taken from: the rations that go. */
export function takesOf(rules: NeedsRules, day: DayCost): Map<string, Record<string, number>> {
  const takes = new Map<string, Record<string, number>>();
  for (const { taken } of day.diners) {
    for (const { fromId, rations } of taken) {
      const mine = takes.get(fromId) ?? {};
      mine[rules.rationItemId] = (mine[rules.rationItemId] ?? 0) + rations;
      takes.set(fromId, mine);
    }
  }
  return takes;
}

/** The rations the group ate. */
export const rationsEaten = (day: DayCost): number =>
  day.diners.reduce(
    (total, { taken }) => total + taken.reduce((eaten, { rations }) => eaten + rations, 0),
    0,
  );

/** A creature with the exhaustion it has and no hunger or thirst held of it. */
const justTired = (exhaustion: number): NeedState => ({
  exhaustion,
  daysWithoutFood: 0,
  hungerLevels: 0,
  thirstLevels: 0,
});

/**
 * What a night does to somebody before anything is rolled: what its day of food and water does and, when the night
 * asks a save for going without a long rest (`sleepRules` is the rules then, or null), that the save may be the one
 * that kills, if hunger and thirst left it as tired as they could. `exhaustion` is the one it has when its day of
 * food is not counted.
 */
export function fateOfNight(
  sleepRules: NeedsRules | null,
  hunger: DinerCost | null,
  exhaustion: number,
): Fate {
  if (hunger !== null && hunger.fate !== 'survives') return hunger.fate;
  if (sleepRules === null) return 'survives';
  const worst = hunger === null ? exhaustion : hunger.ifFailed.exhaustion;
  return sleepRules.isFatal(justTired(sleepRules.afterSleepless(worst, false)))
    ? 'diesIfSaveFails'
    : 'survives';
}

/** How a creature's save after a night without sleep ended. */
export type Sleepless = {
  /** The roll of the save and what it had to reach. */
  save: { total: number; dc: number };
  /** The exhaustion it has after the night. */
  exhaustion: number;
  /** Whether that kills it. */
  dies: boolean;
};

/** What the modifier of the save after a night without sleep is for a creature with that exhaustion, given its bonus. */
export const sleeplessModifier = (rules: NeedsRules, exhaustion: number, bonus: number): number =>
  rules.saveModifier(justTired(exhaustion), bonus);

/** The end of a night without sleep for one creature, given what it rolled for the save the night asked it. */
export function sleeplessEnd(
  rules: NeedsRules,
  exhaustion: number,
  save: NeedSave,
  total: number,
): Sleepless {
  const after = rules.afterSleepless(exhaustion, total >= save.dc);
  return {
    save: { total, dc: save.dc },
    exhaustion: after,
    dies: rules.isFatal(justTired(after)),
  };
}

/** The creature as it goes to sleep: with the exhaustion that hunger and thirst left it. */
export const dayEnded = (sleeper: Sleeper, state: NeedState): Sleeper => ({
  ...sleeper,
  exhaustion: state.exhaustion,
});

/** The creature after the rest, which cannot recover the exhaustion that hunger and thirst hold. */
export const slept = (rules: NeedsRules, state: NeedState, rested: Sleeper): Sleeper => ({
  ...rested,
  exhaustion: rules.exhaustionAfterRest(state, rested.exhaustion),
});

/** The creature that did not live to rest. */
export const died = (sleeper: Sleeper, state: Pick<NeedState, 'exhaustion'>): Sleeper => ({
  ...sleeper,
  hitPoints: 0,
  temporaryHitPoints: 0,
  exhaustion: state.exhaustion,
});

/**
 * What a creature says of what it ate and drank, and of its save and its death, in the line of the record. A
 * journey says only its death: what it ate and saved were the days of a journey, not the one the line is of.
 */
export const needsLine = (
  { cost, save, dies }: Settled,
  journey: boolean,
): Pick<RestedLine, 'food' | 'water' | 'save' | 'dies'> => ({
  ...(journey ? {} : { food: cost.intake.food, water: cost.intake.water }),
  ...(save === null || journey ? {} : { save }),
  ...(dies ? { dies: true as const } : {}),
});

/** What a creature says of its save after a night without sleep and of its death, in the line of the record; a journey says only its death. */
export const sleeplessLine = (
  { save, dies }: Sleepless,
  journey: boolean,
): Pick<RestedLine, 'sleep_save' | 'dies'> => ({
  ...(journey ? {} : { sleep_save: save }),
  ...(dies ? { dies: true as const } : {}),
});

/** What the line of the record says of the group: the rations that went and where there was food or water at hand. */
export const needsBody = (
  days: readonly DayCost[],
  { foodHere, waterNear }: { foodHere: boolean; waterNear: boolean },
): NonNullable<RestEventBody['needs']> => ({
  rations: days.reduce((total, day) => total + rationsEaten(day), 0),
  ...(foodHere ? { food_here: true as const } : {}),
  ...(waterNear ? { water_near: true as const } : {}),
});

/** What the game master is told of what the day costs one creature, before anything is done. */
export type NeedsDiner = {
  characterId: string;
  food: Share;
  water: Share;
  /** Whose rations it eats, and how many of each; its own first. */
  rations: readonly { fromId: string; count: number }[];
  /** The full waterskins it empties. */
  waterskins: number;
  save: NeedSave | null;
  fate: Fate;
  /** The exhaustion it ends up with after the night: if it passes its save (or has none) and if it fails. */
  exhaustion: { passed: number; failed: number };
};

/** What a night costs one creature at a table that asks a save for the nights without a long rest. */
export type SleepDiner = {
  characterId: string;
  /** The save the night asks of it, or null when the night is a long rest. */
  save: NeedSave | null;
  /** What the night could do to it, whatever the cause. */
  fate: Fate;
};

/** What the nights without a long rest ask of the group: `on` is whether the table asks a save for them. */
export type SleepPreview = { on: false } | { on: true; diners: readonly SleepDiner[] };

/** What the day costs the group, told before anything is done. */
export type NeedsPreview =
  | { mode: 'off' }
  | {
      mode: 'count';
      foodHere: boolean;
      waterNear: boolean;
      /** What the group lacks: rations and waterskins that nobody has to give. */
      missing: DayCost['missing'];
      diners: readonly NeedsDiner[];
    };

/** The exhaustion a creature wakes up with after a day that ends as `state` says, or goes on with when it does not sleep. */
export const wakesWith = (
  policy: RestPolicy,
  rules: NeedsRules,
  kind: 'long' | 'sleepless',
  sleeper: Sleeper,
  state: NeedState,
): number =>
  kind === 'long'
    ? slept(rules, state, policy.afterLongRest(dayEnded(sleeper, state), null)).exhaustion
    : dayEnded(sleeper, state).exhaustion;

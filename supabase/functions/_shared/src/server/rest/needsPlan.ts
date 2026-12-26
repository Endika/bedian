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

export type Eater = {
  characterId: string;
  placed: readonly { boardId: string }[];
  sleeper: Pick<Sleeper, 'exhaustion'>;
  sheet: Pick<RestSheet, 'items'>;
};

export const NO_WEAR: NeedsWear = {
  daysWithoutFood: 0,
  hungerLevels: 0,
  thirstLevels: 0,
  emptyWaterskins: 0,
};

const stockOf = (rules: NeedsRules, { items }: Eater['sheet'], worn: NeedsWear) => {
  const waterskins = items[rules.waterskinItemId] ?? 0;
  return {
    rations: items[rules.rationItemId] ?? 0,
    waterskins,
    fullWaterskins: Math.max(0, waterskins - worn.emptyWaterskins),
  };
};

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

export type Settled = {
  cost: DinerCost;
  /** Null when the day asked for no save. */
  save: { total: number; dc: number } | null;
  state: NeedState;
  /** After the day. */
  wear: NeedsWear;
  dies: boolean;
};

/** `save` roll only if the day asked for one. */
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

/** The rations taken, by whose equipment they come from. */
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

const rationsEaten = (day: DayCost): number =>
  day.diners.reduce(
    (total, { taken }) => total + taken.reduce((eaten, { rations }) => eaten + rations, 0),
    0,
  );

/** With no hunger or thirst. */
const justTired = (exhaustion: number): NeedState => ({
  exhaustion,
  daysWithoutFood: 0,
  hungerLevels: 0,
  thirstLevels: 0,
});

/** `exhaustion` applies when the day of food is not counted. */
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

export type Sleepless = {
  save: { total: number; dc: number };
  /** After the night. */
  exhaustion: number;
  dies: boolean;
};

export const sleeplessModifier = (rules: NeedsRules, exhaustion: number, bonus: number): number =>
  rules.saveModifier(justTired(exhaustion), bonus);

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

/** With the exhaustion hunger and thirst left. */
export const dayEnded = (sleeper: Sleeper, state: NeedState): Sleeper => ({
  ...sleeper,
  exhaustion: state.exhaustion,
});

/** Rest cannot recover the exhaustion that hunger and thirst hold. */
export const slept = (rules: NeedsRules, state: NeedState, rested: Sleeper): Sleeper => ({
  ...rested,
  exhaustion: rules.exhaustionAfterRest(state, rested.exhaustion),
});

export const died = (sleeper: Sleeper, state: Pick<NeedState, 'exhaustion'>): Sleeper => ({
  ...sleeper,
  hitPoints: 0,
  temporaryHitPoints: 0,
  exhaustion: state.exhaustion,
});

/** A journey tells only the death: what was eaten and saved was on other days than the line's. */
export const needsLine = (
  { cost, save, dies }: Settled,
  journey: boolean,
): Pick<RestedLine, 'food' | 'water' | 'save' | 'dies'> => ({
  ...(journey ? {} : { food: cost.intake.food, water: cost.intake.water }),
  ...(save === null || journey ? {} : { save }),
  ...(dies ? { dies: true as const } : {}),
});

/** A journey tells only the death. */
export const sleeplessLine = (
  { save, dies }: Sleepless,
  journey: boolean,
): Pick<RestedLine, 'sleep_save' | 'dies'> => ({
  ...(journey ? {} : { sleep_save: save }),
  ...(dies ? { dies: true as const } : {}),
});

export const needsBody = (
  days: readonly DayCost[],
  { foodHere, waterNear }: { foodHere: boolean; waterNear: boolean },
): NonNullable<RestEventBody['needs']> => ({
  rations: days.reduce((total, day) => total + rationsEaten(day), 0),
  ...(foodHere ? { food_here: true as const } : {}),
  ...(waterNear ? { water_near: true as const } : {}),
});

/** Told before anything is done. */
export type NeedsDiner = {
  characterId: string;
  food: Share;
  water: Share;
  /** Its own first. */
  rations: readonly { fromId: string; count: number }[];
  waterskins: number;
  save: NeedSave | null;
  fate: Fate;
  /** After the night, passing the save (or having none) and failing it. */
  exhaustion: { passed: number; failed: number };
};

/** For a table that asks a save for nights without a long rest. */
export type SleepDiner = {
  characterId: string;
  /** Null when the night is a long rest. */
  save: NeedSave | null;
  /** Whatever the cause. */
  fate: Fate;
};

export type SleepPreview = { on: false } | { on: true; diners: readonly SleepDiner[] };

/** Told before anything is done. */
export type NeedsPreview =
  | { mode: 'off' }
  | {
      mode: 'count';
      foodHere: boolean;
      waterNear: boolean;
      /** Rations and waterskins nobody has. */
      missing: DayCost['missing'];
      diners: readonly NeedsDiner[];
    };

/** Also what it goes on with when it does not sleep. */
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

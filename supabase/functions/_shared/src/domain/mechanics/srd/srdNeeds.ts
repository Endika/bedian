// Generated from src/domain/mechanics/srd/srdNeeds.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { dayCostOf } from '../dayCost.ts';
import type { Intake, NeedSave, NeedState, NeedsPolicy, NeedsRules, Share } from '../NeedsPolicy.ts';
import { EXHAUSTION_ROLL_PENALTY } from './srdCombat.ts';

/** SRD 5.2.1 "Exhaustion": «You die if your Exhaustion level is 6». */
const FATAL_EXHAUSTION = 6;

/** SRD 5.2.1 "Malnutrition": «A creature that eats nothing for 5 days automatically gains 1 Exhaustion level». */
const STARVING_DAY = 5;

/** SRD 5.2.1 "Malnutrition": «must succeed on a DC 10 Constitution saving throw». */
const MALNUTRITION_SAVE: NeedSave = { abilityId: 'con', dc: 10 };

/** The difficulty of the save of the first night in a row without a long rest, and what each further night adds. */
const SLEEPLESS_DC = 10;
const SLEEPLESS_DC_STEP = 5;

/** The levels a day of hunger and thirst adds, and whether the days without food are one more. */
function levelsOf(
  state: NeedState,
  intake: Intake,
  savePassed: boolean,
): { hunger: number; thirst: number; daysWithoutFood: number } {
  const daysWithoutFood = intake.food === 'none' ? state.daysWithoutFood + 1 : 0;
  const starving = daysWithoutFood >= STARVING_DAY;
  const weak = intake.food === 'little' && !savePassed;
  const parched = intake.water === 'little' || intake.water === 'none';
  return { hunger: starving || weak ? 1 : 0, thirst: parched ? 1 : 0, daysWithoutFood };
}

/**
 * SRD 5.2.1 hunger and thirst, for a Small or Medium creature, which needs «1 gallon» of water a day: «A Waterskin
 * holds up to 4 pints», so two a day. A ration is a day of food. «A creature that drinks less than half the
 * required water for a day gains 1 Exhaustion level at the day's end»; «A creature that eats but consumes less
 * than half the required food for a day must succeed on a DC 10 Constitution saving throw or gain 1 Exhaustion
 * level»; exhaustion from either «can't be removed until the creature» takes the full amount of a day.
 */
const rules: NeedsRules = {
  portionsPerDay: 1,
  waterskinsPerDay: 2,
  rationItemId: 'rations',
  waterskinItemId: 'waterskin',

  shareOf(got, needed): Share {
    if (got >= needed) return 'all';
    if (got * 2 >= needed) return 'half';
    return got > 0 ? 'little' : 'none';
  },

  saveModifier: (state, bonus) => bonus - EXHAUSTION_ROLL_PENALTY * state.exhaustion,

  endOfDay: (_state, intake) => (intake.food === 'little' ? MALNUTRITION_SAVE : null),

  afterDay(state, intake, savePassed): NeedState {
    const { hunger, thirst, daysWithoutFood } = levelsOf(state, intake, savePassed);
    return {
      exhaustion: Math.min(FATAL_EXHAUSTION, state.exhaustion + hunger + thirst),
      daysWithoutFood,
      hungerLevels: intake.food === 'all' ? 0 : state.hungerLevels + hunger,
      thirstLevels: intake.water === 'all' ? 0 : state.thirstLevels + thirst,
    };
  },

  exhaustionAfterRest: (state, restedExhaustion) =>
    Math.max(restedExhaustion, Math.min(state.exhaustion, state.hungerLevels + state.thirstLevels)),

  isFatal: (state) => state.exhaustion >= FATAL_EXHAUSTION,

  sleeplessSave: (nightsBefore) => ({
    abilityId: 'con',
    dc: SLEEPLESS_DC + SLEEPLESS_DC_STEP * nightsBefore,
  }),

  afterSleepless: (exhaustion, savePassed) =>
    savePassed ? exhaustion : Math.min(FATAL_EXHAUSTION, exhaustion + 1),
};

export const srdNeeds: NeedsPolicy = {
  ...rules,
  dayCost: (diners, surroundings) => dayCostOf(rules, diners, surroundings),
};

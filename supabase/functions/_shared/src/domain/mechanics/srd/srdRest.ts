// Generated from src/domain/mechanics/srd/srdRest.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { VitalStatus } from '../CombatPolicy.ts';
import type { ClassHitDie, LongRestKind, RestPolicy, Sleeper } from '../RestPolicy.ts';

/** SRD 5.2.1 "Long Rest": «Exhaustion Reduced … its level decreases by 1». */
const EXHAUSTION_REMOVED = 1;

/** SRD 5.2.1 "Stabilizing a Character": a Stable creature that isn't healed «regains 1 Hit Point after 1d4 hours». */
const STABLE_WAKES_WITH = 1;

/** Only stone does not wear off in a night: the SRD ends the other conditions before that, or lets a rest end them. */
const OUTLASTS_A_NIGHT = 'petrified';

const KINDS: Readonly<Record<VitalStatus, LongRestKind>> = {
  up: 'rests',
  stable: 'wakes',
  dying: 'refused',
  down: 'refused',
  dead: 'out',
};

/**
 * SRD 5.2.1 "Short Rest": «To start a Short Rest, you must have at least 1 Hit Point», and for each Hit Point Die
 * spent «roll the die and add your Constitution modifier to it. You regain Hit Points equal to the total (minimum of
 * 1 Hit Point)». "Multiclassing": dice of the same type pool together and those of different types are tracked apart.
 */
const MINIMUM_HEALED = 1;

const leftOf = ({ hitDice, spentHitDice }: Sleeper): Record<string, number> =>
  Object.fromEntries(
    Object.entries(hitDice).map(([sides, total]) => [sides, total - (spentHitDice[sides] ?? 0)]),
  );

/**
 * SRD 5.2.1 long rest. To start one «you must have at least 1 Hit Point», so a creature that is dying or down
 * stops it and a dead one is not in it. A stable one has 0 and cannot rest: it only gets its 1 hit point back.
 * Whoever does rest «regains all lost Hit Points and all spent Hit Point Dice», loses its Temporary Hit Points,
 * which «last until they're depleted or you finish a Long Rest», and loses 1 level of exhaustion.
 */
export const srdRest: RestPolicy = {
  longRestKind: (status) => KINDS[status],

  longRestRoll: () => null,

  afterLongRest(sleeper): Sleeper {
    switch (KINDS[sleeper.status]) {
      case 'rests':
        return {
          ...sleeper,
          hitPoints: sleeper.maxHitPoints,
          temporaryHitPoints: 0,
          exhaustion: Math.max(0, sleeper.exhaustion - EXHAUSTION_REMOVED),
          spentHitDice: {},
        };
      case 'wakes':
        return { ...sleeper, hitPoints: STABLE_WAKES_WITH };
      default:
        return sleeper;
    }
  },

  conditionsAfterLongRest: (conditions) => conditions.filter((id) => id === OUTLASTS_A_NIGHT),

  shortRestStarts: (status) => status === 'up',

  hitDicePool(classes: readonly ClassHitDie[]) {
    const pool: Record<string, number> = {};
    for (const { level, die } of classes) pool[die] = (pool[die] ?? 0) + level;
    return pool;
  },

  hitDiceLeft: leftOf,

  hitDieRoll(sleeper, sides) {
    if (sleeper.status !== 'up' || (leftOf(sleeper)[sides] ?? 0) < 1) return null;
    const { constitutionModifier } = sleeper;
    return `1d${sides}${constitutionModifier < 0 ? '-' : '+'}${Math.abs(constitutionModifier)}`;
  },

  afterHitDie(sleeper, sides, rolled): Sleeper {
    return {
      ...sleeper,
      hitPoints: Math.min(
        sleeper.maxHitPoints,
        sleeper.hitPoints + Math.max(MINIMUM_HEALED, rolled),
      ),
      spentHitDice: { ...sleeper.spentHitDice, [sides]: (sleeper.spentHitDice[sides] ?? 0) + 1 },
    };
  },
};

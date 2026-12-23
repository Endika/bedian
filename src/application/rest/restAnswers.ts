import {
  boolean,
  integer,
  isObject,
  list,
  literal,
  Mismatch,
  nullable,
  type Parser,
  readOrNull,
  string,
} from '../../domain/shared/schema';
import type {
  Change,
  HitDiceSize,
  HitDiceView,
  JourneyPreview,
  NeedsDiner,
  NeedsMode,
  NeedsPreview,
  NeedsView,
  RestKind,
  RestMember,
  RestPreview,
  Share,
  ShortMember,
  SleepDiner,
  SleepPreview,
  Spent,
} from './RestGateway';

/** Reads the fields it needs of an object and ignores the rest: the server may say more in a later version. */
const field = <T>(value: unknown, key: string, parse: Parser<T>): T => {
  if (!isObject(value)) throw new Mismatch();
  return parse(value[key]);
};

/** Like `field`, for what an older server leaves out: null when the key is not there. */
const optionalField = <T>(value: unknown, key: string, parse: Parser<T>): T | null => {
  if (!isObject(value)) throw new Mismatch();
  return value[key] === undefined ? null : parse(value[key]);
};

const diceSize: Parser<HitDiceSize> = (value) => ({
  sides: field(value, 'sides', integer),
  total: field(value, 'total', integer),
  left: field(value, 'left', integer),
});

const shortMember: Parser<ShortMember> = (value) => ({
  starts: field(value, 'starts', boolean),
  dice: field(value, 'dice', list(diceSize)),
});

const change: Parser<Change> = (value) => ({
  from: field(value, 'from', integer),
  to: field(value, 'to', integer),
});

const hitPoints: Parser<NonNullable<RestMember['hitPoints']>> = (value) => ({
  ...change(value),
  max: field(value, 'max', integer),
});

const member: Parser<RestMember> = (value) => ({
  characterId: field(value, 'characterId', string),
  name: field(value, 'name', string),
  kind: field(value, 'kind', literal<RestKind>('rests', 'wakes', 'refused', 'out', 'unreadable')),
  chosen: field(value, 'chosen', boolean),
  hitPoints: field(value, 'hitPoints', nullable(hitPoints)),
  temporaryHitPoints: field(value, 'temporaryHitPoints', nullable(change)),
  exhaustion: field(value, 'exhaustion', nullable(change)),
  dice: field(value, 'dice', nullable(string)),
  short: optionalField(value, 'short', shortMember),
});

const share = literal<Share>('all', 'half', 'little', 'none');

const needsDiner: Parser<NeedsDiner> = (value) => ({
  characterId: field(value, 'characterId', string),
  food: field(value, 'food', share),
  water: field(value, 'water', share),
  rations: field(
    value,
    'rations',
    list((each) => ({
      fromId: field(each, 'fromId', string),
      count: field(each, 'count', integer),
    })),
  ),
  waterskins: field(value, 'waterskins', integer),
  save: field(
    value,
    'save',
    nullable((each) => ({
      abilityId: field(each, 'abilityId', string),
      dc: field(each, 'dc', integer),
    })),
  ),
  fate: field(value, 'fate', literal<NeedsDiner['fate']>('survives', 'dies', 'diesIfSaveFails')),
  exhaustion: field(value, 'exhaustion', (each) => ({
    passed: field(each, 'passed', integer),
    failed: field(each, 'failed', integer),
  })),
});

const needsPreview: Parser<NeedsPreview> = (value) => {
  const mode = field(value, 'mode', literal<NeedsMode>('off', 'count'));
  if (mode === 'off') return { mode };
  return {
    mode,
    foodHere: field(value, 'foodHere', boolean),
    waterNear: field(value, 'waterNear', boolean),
    missing: field(value, 'missing', (each) => ({
      rations: field(each, 'rations', integer),
      waterskins: field(each, 'waterskins', integer),
    })),
    diners: field(value, 'diners', list(needsDiner)),
  };
};

const sleepDiner: Parser<SleepDiner> = (value) => ({
  characterId: field(value, 'characterId', string),
  save: field(
    value,
    'save',
    nullable((each) => ({
      abilityId: field(each, 'abilityId', string),
      dc: field(each, 'dc', integer),
    })),
  ),
  fate: field(value, 'fate', literal<SleepDiner['fate']>('survives', 'dies', 'diesIfSaveFails')),
});

const sleepPreview: Parser<SleepPreview> = (value) =>
  field(value, 'on', boolean)
    ? { on: true, diners: field(value, 'diners', list(sleepDiner)) }
    : { on: false };

const needsView: Parser<NeedsView> = (value) => ({
  rations: field(value, 'rations', integer),
  waterskins: field(value, 'waterskins', (each) => ({
    full: field(each, 'full', integer),
    total: field(each, 'total', integer),
  })),
  daysWithoutFood: field(value, 'daysWithoutFood', integer),
  hungerLevels: field(value, 'hungerLevels', integer),
  thirstLevels: field(value, 'thirstLevels', integer),
});

const journeyPreview: Parser<JourneyPreview> = (value) => ({
  asked: field(value, 'asked', integer),
  days: field(value, 'days', integer),
  stop: field(
    value,
    'stop',
    nullable((each) => ({
      day: field(each, 'day', integer),
      characterIds: field(each, 'characterIds', list(string)),
    })),
  ),
  rations: field(
    value,
    'rations',
    list((each) => ({
      fromId: field(each, 'fromId', string),
      count: field(each, 'count', integer),
    })),
  ),
  missing: field(value, 'missing', (each) => ({
    rations: field(each, 'rations', integer),
    waterskins: field(each, 'waterskins', integer),
    from: field(each, 'from', nullable(integer)),
  })),
  tired: field(
    value,
    'tired',
    list((each) => ({
      characterId: field(each, 'characterId', string),
      exhaustion: field(each, 'exhaustion', integer),
    })),
  ),
});

const currentHitPoints: Parser<HitDiceView['hitPoints']> = (value) => ({
  current: field(value, 'current', integer),
  max: field(value, 'max', integer),
});

const hitDiceView: Parser<HitDiceView> = (value) => ({
  characterId: field(value, 'characterId', string),
  hitPoints: field(value, 'hitPoints', currentHitPoints),
  dice: field(
    value,
    'dice',
    list((die) => ({
      ...diceSize(die),
      roll: field(die, 'roll', nullable(string)),
    })),
  ),
  open: field(value, 'open', boolean),
  needs: optionalField(value, 'needs', needsView),
});

/** The day a `view` or an `apply` answer says, or null when it does not say one. */
export const dayFromJson = (raw: unknown): number | null =>
  readOrNull((value) => field(value, 'day', integer), raw);

export const previewFromJson = (raw: unknown): RestPreview | null =>
  readOrNull(
    (value) => ({
      day: field(value, 'day', integer),
      members: field(value, 'members', list(member)),
      needs: optionalField(value, 'needs', needsPreview),
      sleep: optionalField(value, 'sleep', sleepPreview),
      journey: optionalField(value, 'journey', journeyPreview),
    }),
    raw,
  );

/** The mode a `needs` answer says. */
export const needsModeFromJson = (raw: unknown): NeedsMode | null =>
  readOrNull((value) => field(value, 'mode', literal<NeedsMode>('off', 'count')), raw);

/** Whether a `sleep` answer says that the save is asked. */
export const sleepSavesFromJson = (raw: unknown): boolean | null =>
  readOrNull((value) => field(value, 'on', boolean), raw);

/** What a `view` answer says of the hit dice of a character, or null when it is not an answer; it holds null when it says none. */
export const hitDiceFromJson = (raw: unknown): { short: HitDiceView | null } | null =>
  readOrNull((value) => ({ short: optionalField(value, 'short', hitDiceView) }), raw);

/** What a `spend` answer says: the hit points gained, if it says. */
export const spentFromJson = (raw: unknown): Spent | null =>
  readOrNull((value) => ({ healed: optionalField(value, 'healed', integer) }), raw);

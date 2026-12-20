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
} from '../character/schema';
import type {
  Change,
  HitDiceSize,
  HitDiceView,
  RestKind,
  RestMember,
  RestPreview,
  ShortMember,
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
});

/** The day a `view` or an `apply` answer says, or null when it does not say one. */
export const dayFromJson = (raw: unknown): number | null =>
  readOrNull((value) => field(value, 'day', integer), raw);

export const previewFromJson = (raw: unknown): RestPreview | null =>
  readOrNull(
    (value) => ({
      day: field(value, 'day', integer),
      members: field(value, 'members', list(member)),
    }),
    raw,
  );

/** What a `view` answer says of the hit dice of a character, or null when it is not an answer; it holds null when it says none. */
export const hitDiceFromJson = (raw: unknown): { short: HitDiceView | null } | null =>
  readOrNull((value) => ({ short: optionalField(value, 'short', hitDiceView) }), raw);

/** What a `spend` answer says: the hit points gained, if it says. */
export const spentFromJson = (raw: unknown): Spent | null =>
  readOrNull((value) => ({ healed: optionalField(value, 'healed', integer) }), raw);

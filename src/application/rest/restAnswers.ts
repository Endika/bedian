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
import type { Change, RestKind, RestMember, RestPreview } from './RestGateway';

/** Reads the fields it needs of an object and ignores the rest: the server may say more in a later version. */
const field = <T>(value: unknown, key: string, parse: Parser<T>): T => {
  if (!isObject(value)) throw new Mismatch();
  return parse(value[key]);
};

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

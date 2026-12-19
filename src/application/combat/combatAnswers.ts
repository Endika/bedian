import { TOKEN_SIDES } from '../../domain/board/GridMap';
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
import type { Acted, CombatEntry, CombatView, Resources, Standing } from './CombatGateway';

/** Reads the fields it needs of an object and ignores the rest: the server may say more in a later version. */
const field = <T>(value: unknown, key: string, parse: Parser<T>): T => {
  if (!isObject(value)) throw new Mismatch();
  return parse(value[key]);
};

const resources: Parser<Resources> = (value) => ({
  movementFeet: field(value, 'movementFeet', integer),
  movementLeftFeet: field(value, 'movementLeftFeet', integer),
  action: field(value, 'action', boolean),
  bonus: field(value, 'bonus', boolean),
  reaction: field(value, 'reaction', boolean),
  attacksLeft: field(value, 'attacksLeft', integer),
});

const entry: Parser<CombatEntry> = (value) => ({
  position: field(value, 'position', integer),
  initiative: field(value, 'initiative', nullable(integer)),
  current: field(value, 'current', boolean),
  label: field(value, 'label', nullable(string)),
  side: field(value, 'side', nullable(literal(...TOKEN_SIDES))),
  tokenIds: field(value, 'tokenIds', list(string)),
  count: field(value, 'count', integer),
  mine: field(value, 'mine', boolean),
  controller: field(value, 'controller', nullable(literal('gm', 'player', 'companion'))),
  resources: isObject(value) && value.resources !== undefined ? resources(value.resources) : null,
});

const combat: Parser<CombatView> = (value) => ({
  id: field(value, 'id', string),
  version: field(value, 'version', integer),
  round: field(value, 'round', integer),
  entries: field(value, 'entries', list(entry)),
});

/** What a `view` answer holds: the combat, or `null` for none; the answer itself is `null` when it is not one. */
export const viewFromJson = (raw: unknown): { combat: CombatView | null } | null =>
  readOrNull((value) => ({ combat: field(value, 'combat', nullable(combat)) }), raw);

const standing: Parser<Standing> = (value) =>
  field(value, 'ended', boolean)
    ? { ended: true }
    : {
        ended: false,
        round: field(value, 'round', integer),
        position: field(value, 'position', integer),
      };

export const standingFromJson = (raw: unknown): Standing | null => readOrNull(standing, raw);

export function startedFromJson(raw: unknown): (Standing & { combatId: string }) | null {
  return readOrNull(
    (value) => ({ ...standing(value), combatId: field(value, 'combatId', string) }),
    raw,
  );
}

export const endedFromJson = (raw: unknown): boolean | null =>
  readOrNull((value) => field(value, 'ended', boolean), raw);

export const actedFromJson = (raw: unknown): Acted | null =>
  readOrNull(
    (value) => ({
      round: field(value, 'round', integer),
      position: field(value, 'position', integer),
    }),
    raw,
  );

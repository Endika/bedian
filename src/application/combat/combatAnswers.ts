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
} from '../../domain/shared/schema';
import type {
  Acted,
  AttackOutcome,
  CombatEntry,
  CombatView,
  Resources,
  SaveOutcome,
  Standing,
  Threat,
} from './CombatGateway';

/** Reads the fields it needs of an object and ignores the rest: the server may say more in a later version. */
const field = <T>(value: unknown, key: string, parse: Parser<T>): T => {
  if (!isObject(value)) throw new Mismatch();
  return parse(value[key]);
};

const threat: Parser<Threat> = (value) => ({
  tokenId: field(value, 'tokenId', string),
  reachFeet: field(value, 'reachFeet', integer),
});

const resources: Parser<Resources> = (value) => ({
  movementFeet: field(value, 'movementFeet', integer),
  movementLeftFeet: field(value, 'movementLeftFeet', integer),
  action: field(value, 'action', boolean),
  bonus: field(value, 'bonus', boolean),
  reaction: field(value, 'reaction', boolean),
  holdReaction: field(value, 'holdReaction', (held) =>
    held === undefined ? false : boolean(held),
  ),
  threats: field(value, 'threats', (told) => (told === undefined ? [] : list(threat)(told))),
  attacksLeft: field(value, 'attacksLeft', integer),
});

const optional =
  <T>(parse: Parser<T>): Parser<T | null> =>
  (value) =>
    value === undefined || value === null ? null : parse(value);

const creature: Parser<{ tokenId: string; resources: Resources }> = (value) => ({
  tokenId: field(value, 'tokenId', string),
  resources: field(value, 'resources', resources),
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
  creatures: field(value, 'creatures', (raw) => readOrNull(optional(list(creature)), raw)),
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

/** What a `hold` answer holds: nothing but that it is done. */
export const heldFromJson = (raw: unknown): true | null => (isObject(raw) ? true : null);

export const endedFromJson = (raw: unknown): boolean | null =>
  readOrNull((value) => field(value, 'ended', boolean), raw);

const fellOf = (value: unknown) => readOrNull(optional(literal('down', 'dying', 'dead')), value);

const attack: Parser<AttackOutcome> = (value) => ({
  total: field(value, 'total', integer),
  natural: field(value, 'natural', integer),
  outcome: field(value, 'outcome', nullable(literal('hit', 'miss', 'crit'))),
  against: field(value, 'against', optional(integer)),
  damage: field(value, 'damage', optional(integer)),
  fell: field(value, 'fell', fellOf),
});

const saveOutcome: Parser<SaveOutcome> = (value) => ({
  tokenId: field(value, 'tokenId', string),
  total: field(value, 'total', optional(integer)),
  natural: field(value, 'natural', optional(integer)),
  outcome: field(value, 'outcome', literal('success', 'failure')),
  damage: field(value, 'damage', optional(integer)),
  fell: field(value, 'fell', fellOf),
});

/** What an `act` answer holds. The act is done once the server answers, so an attack that is not read as one is none, not a failure. */
export const actedFromJson = (raw: unknown): Acted | null =>
  readOrNull(
    (value) => ({
      round: field(value, 'round', integer),
      position: field(value, 'position', integer),
      attack: field(value, 'attack', (one) => readOrNull(optional(attack), one)),
      saves: field(value, 'saves', (many) => readOrNull(optional(list(saveOutcome)), many) ?? []),
    }),
    raw,
  );

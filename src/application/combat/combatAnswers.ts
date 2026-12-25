import { TOKEN_SIDES } from '../../domain/board/GridMap';
import { CLASS_FEATURES } from '../../domain/character/ClassFeatures';
import {
  boolean,
  fields,
  integer,
  isObject,
  list,
  literal,
  mapped,
  nullable,
  optional,
  orNone,
  type Parser,
  reader,
  readOrNull,
  string,
} from '../../domain/shared/schema';
import type {
  Acted,
  AttackOutcome,
  CombatView,
  Resources,
  SaveOutcome,
  Standing,
} from './CombatGateway';

/** What is only there to be shown: when it cannot be read there is none, and the rest of the answer still holds. */
const forgiving =
  <T>(parse: Parser<T>): Parser<T | null> =>
  (value) =>
    readOrNull(orNone(parse), value);

const resources: Parser<Resources> = fields({
  movementFeet: integer,
  movementLeftFeet: integer,
  action: boolean,
  bonus: boolean,
  reaction: boolean,
  holdReaction: optional(boolean, false),
  threats: optional(list(fields({ tokenId: string, reachFeet: integer })), []),
  attacksLeft: integer,
  features: optional(
    list(
      fields({
        id: literal(...CLASS_FEATURES),
        economy: literal('action', 'bonus', 'none'),
        uses: nullable(fields({ left: integer, max: integer })),
      }),
    ),
    [],
  ),
});

const combat: Parser<CombatView> = fields({
  id: string,
  version: integer,
  round: integer,
  entries: list(
    fields({
      position: integer,
      initiative: nullable(integer),
      current: boolean,
      label: nullable(string),
      side: nullable(literal(...TOKEN_SIDES)),
      tokenIds: list(string),
      count: integer,
      mine: boolean,
      controller: nullable(literal('gm', 'player', 'companion')),
      resources: optional(resources, null),
      creatures: forgiving(list(fields({ tokenId: string, resources }))),
    }),
  ),
});

/** What a `view` answer holds: the combat, or `null` for none; the answer itself is `null` when it is not one. */
export const viewFromJson = reader(fields({ combat: nullable(combat) }));

const ended = fields({ ended: boolean });

const standing: Parser<Standing> = (value) =>
  ended(value).ended
    ? { ended: true }
    : { ended: false, ...fields({ round: integer, position: integer })(value) };

export const standingFromJson = reader(standing);

export const startedFromJson = reader((value) => ({
  ...standing(value),
  ...fields({ combatId: string })(value),
}));

/** What a `hold` answer holds: nothing but that it is done. */
export const heldFromJson = (raw: unknown): true | null => (isObject(raw) ? true : null);

export const endedFromJson = reader(mapped(ended, (read) => read.ended));

const fell = forgiving(literal('down', 'dying', 'dead'));

const attack: Parser<AttackOutcome> = fields({
  total: integer,
  natural: integer,
  outcome: nullable(literal('hit', 'miss', 'crit')),
  against: orNone(integer),
  damage: orNone(integer),
  fell,
});

const save: Parser<SaveOutcome> = fields({
  tokenId: string,
  total: orNone(integer),
  natural: orNone(integer),
  outcome: literal('success', 'failure'),
  damage: orNone(integer),
  fell,
});

/** What an `act` answer holds. The act is done once the server answers, so an attack that is not read as one is none, not a failure. */
const acted: Parser<Acted> = fields({
  round: integer,
  position: integer,
  attack: forgiving(attack),
  saves: mapped(forgiving(list(save)), (saves) => saves ?? []),
});
export const actedFromJson = reader(acted);

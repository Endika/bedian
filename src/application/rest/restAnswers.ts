import {
  boolean,
  fields,
  integer,
  list,
  literal,
  mapped,
  nullable,
  optional,
  type Parser,
  reader,
  string,
  tagged,
} from '../../domain/shared/schema';
import type {
  HitDiceView,
  JourneyPreview,
  NeedsPreview,
  NeedsView,
  RestMember,
  RestPreview,
  SleepPreview,
  Spent,
} from './RestGateway';

/** For what an older server leaves out. */
const sinceThen = <T>(parse: Parser<T>) => optional(parse, null);

const diceSize = { sides: integer, total: integer, left: integer };
const change = { from: integer, to: integer };
const rations = list(fields({ fromId: string, count: integer }));
const lacking = { rations: integer, waterskins: integer };

const member: Parser<RestMember> = fields({
  characterId: string,
  name: string,
  kind: literal('rests', 'wakes', 'refused', 'out', 'unreadable'),
  chosen: boolean,
  hitPoints: nullable(fields({ ...change, max: integer })),
  temporaryHitPoints: nullable(fields(change)),
  exhaustion: nullable(fields(change)),
  dice: nullable(string),
  short: sinceThen(fields({ starts: boolean, dice: list(fields(diceSize)) })),
});

const share = literal('all', 'half', 'little', 'none');

/** What a night asks of a character and how it may end. */
const night = {
  characterId: string,
  save: nullable(fields({ abilityId: string, dc: integer })),
  fate: literal('survives', 'dies', 'diesIfSaveFails'),
};

const needsPreview = tagged<NeedsPreview>('mode', {
  off: fields({ mode: literal('off') }),
  count: fields({
    mode: literal('count'),
    foodHere: boolean,
    waterNear: boolean,
    missing: fields(lacking),
    diners: list(
      fields({
        ...night,
        food: share,
        water: share,
        rations,
        waterskins: integer,
        exhaustion: fields({ passed: integer, failed: integer }),
      }),
    ),
  }),
});

const sleepPreview: Parser<SleepPreview> = (value) =>
  fields({ on: boolean })(value).on
    ? { on: true, ...fields({ diners: list(fields(night)) })(value) }
    : { on: false };

const needsView: Parser<NeedsView> = fields({
  rations: integer,
  waterskins: fields({ full: integer, total: integer }),
  daysWithoutFood: integer,
  hungerLevels: integer,
  thirstLevels: integer,
});

const journeyPreview: Parser<JourneyPreview> = fields({
  asked: integer,
  days: integer,
  stop: nullable(fields({ day: integer, characterIds: list(string) })),
  rations,
  missing: fields({ ...lacking, from: nullable(integer) }),
  tired: list(fields({ characterId: string, exhaustion: integer })),
});

const hitDiceView: Parser<HitDiceView> = fields({
  characterId: string,
  hitPoints: fields({ current: integer, max: integer }),
  dice: list(fields({ ...diceSize, roll: nullable(string) })),
  open: boolean,
  needs: sinceThen(needsView),
});

/** The day a `view` or an `apply` answer says, or null when it does not say one. */
export const dayFromJson = reader(mapped(fields({ day: integer }), ({ day }) => day));

const preview: Parser<RestPreview> = fields({
  day: integer,
  members: list(member),
  needs: sinceThen(needsPreview),
  sleep: sinceThen(sleepPreview),
  journey: sinceThen(journeyPreview),
});
export const previewFromJson = reader(preview);

/** The mode a `needs` answer says. */
export const needsModeFromJson = reader(
  mapped(fields({ mode: literal('off', 'count') }), ({ mode }) => mode),
);

/** Whether a `sleep` answer says that the save is asked. */
export const sleepSavesFromJson = reader(mapped(fields({ on: boolean }), ({ on }) => on));

/** What a `view` answer says of the hit dice of a character, or null when it is not an answer; it holds null when it says none. */
export const hitDiceFromJson = reader(fields({ short: sinceThen(hitDiceView) }));

/** What a `spend` answer says: the hit points gained, if it says. */
const spent: Parser<Spent> = fields({ healed: sinceThen(integer) });
export const spentFromJson = reader(spent);

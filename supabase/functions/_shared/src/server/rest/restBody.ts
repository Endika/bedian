// Generated from src/server/rest/restBody.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Intake } from '../../domain/mechanics/NeedsPolicy.ts';
import { MAX_DAY, MAX_JOURNEY_DAYS } from '../../domain/mechanics/RestPolicy.ts';
import {
  between,
  boolean,
  distinct,
  fields,
  isObject,
  literal,
  Mismatch,
  mapped,
  optional,
  orNone,
  type Parser,
  reader,
  where,
  whole,
} from '../../domain/shared/schema.ts';
import { type Body, uuid } from '../body.ts';
import { slug } from '../combat/actBody.ts';

/** A table never has more characters than a board has tokens. */
export const MAX_RESTERS = 100;

export const MAX_BODY_BYTES = 8192;

const MAX_SPELL_LEVEL = 9;

/** As the database allows. */
const MAX_SIDES = 100;

export const parseViewBody = reader(
  fields({ campaignId: uuid, characterId: optional(uuid, null) }),
);

/** `level` 0 is a cantrip. */
export const parseCastBody = reader(
  fields({
    campaignId: uuid,
    characterId: uuid,
    requestKey: uuid,
    spellId: slug,
    level: whole(0, MAX_SPELL_LEVEL),
  }),
);

const share = optional(literal('all', 'half', 'little', 'none'));
const intake = fields({ food: share, water: share });

/** Only what the game master corrects, by character id. */
const corrections: Parser<Record<string, Partial<Intake>>> = (value) => {
  if (!isObject(value) || Object.keys(value).length > MAX_RESTERS) throw new Mismatch();
  return Object.fromEntries(
    Object.entries(value).map(([id, got]) => {
      const { food, water } = intake(got);
      return [uuid(id), { ...(food && { food }), ...(water && { water }) }];
    }),
  );
};

const preview = {
  campaignId: uuid,
  /** Null: everyone at the table who can. */
  characterIds: orNone(distinct(between(1, MAX_RESTERS, uuid))),
  foodHere: optional(boolean, false),
  waterNear: optional(boolean, true),
  corrections: optional(corrections, {}),
  /** A short rest does not end the day; `sleepless` ends it with no rest. */
  kind: optional(literal('long', 'short', 'sleepless'), 'long'),
  /** More than one for a journey. */
  days: optional(whole(1, MAX_JOURNEY_DAYS), 1),
};

const shortInADay = ({ kind, days }: { kind: string; days: number }) =>
  kind !== 'short' || days === 1;

const withSurroundings = <
  Read extends {
    foodHere: boolean;
    waterNear: boolean;
    corrections: Record<string, Partial<Intake>>;
  },
>({
  foodHere,
  waterNear,
  corrections,
  ...read
}: Read) => ({ ...read, surroundings: { foodHere, waterNear, corrections } });

export const parsePreviewBody = reader(
  mapped(where(fields(preview), shortInADay), withSurroundings),
);
export type PreviewBody = Body<typeof parsePreviewBody>;

/** `interrupted` cannot be said of a journey or a sleepless night. */
export const parseApplyBody = reader(
  mapped(
    where(
      fields({
        ...preview,
        requestKey: uuid,
        day: whole(1, MAX_DAY),
        interrupted: optional(boolean, false),
        confirmDeaths: optional(boolean, false),
      }),
      (read) =>
        shortInADay(read) && !(read.interrupted && (read.kind === 'sleepless' || read.days > 1)),
    ),
    withSurroundings,
  ),
);
export type ApplyBody = Body<typeof parseApplyBody>;

export const parseNeedsBody = reader(fields({ campaignId: uuid, mode: literal('off', 'count') }));

export const parseSleepBody = reader(fields({ campaignId: uuid, on: boolean }));

export const parseSpendBody = reader(
  fields({ campaignId: uuid, characterId: uuid, requestKey: uuid, sides: whole(2, MAX_SIDES) }),
);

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

/** The most people one rest is asked for: a table never has more characters than a board has tokens. */
export const MAX_RESTERS = 100;

/** `MAX_RESTERS` ids and the rest of the body fit with room to spare. */
export const MAX_BODY_BYTES = 8192;

const MAX_SPELL_LEVEL = 9;

/** The most sides a die of the rules has, as the database allows. */
const MAX_SIDES = 100;

/** The campaign, and the character whose hit dice are asked for, if any. */
export const parseViewBody = reader(
  fields({ campaignId: uuid, characterId: optional(uuid, null) }),
);

/** The spell a person casts from the sheet, and the level it is cast at: 0 for a cantrip. */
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

/** What the game master says somebody got, by the id of the character: only what they correct. */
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
  /** Who rests, or null for all of the table that can. */
  characterIds: orNone(distinct(between(1, MAX_RESTERS, uuid))),
  foodHere: optional(boolean, false),
  waterNear: optional(boolean, true),
  corrections: optional(corrections, {}),
  /** A long rest ends the day and a short one does not; a night without sleep ends the day with no rest. */
  kind: optional(literal('long', 'short', 'sleepless'), 'long'),
  /** The days it closes in a row: one for a night, more for a journey. */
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

/**
 * As a preview, with the key of the attempt, the day the person saw, whether something stopped the rest before it was
 * over, which a journey or a night without sleep cannot say, and whether the game master accepts that somebody dies.
 */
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

/** Whether the nights without a long rest ask for a save. */
export const parseSleepBody = reader(fields({ campaignId: uuid, on: boolean }));

/** The character, the sides of the hit die it spends and the key of the attempt. */
export const parseSpendBody = reader(
  fields({ campaignId: uuid, characterId: uuid, requestKey: uuid, sides: whole(2, MAX_SIDES) }),
);

// Generated from src/domain/ambient/Town.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { removeUncleanText } from '../board/cleanText.ts';
import { MAX_LABEL_LENGTH } from '../board/GridMap.ts';
import {
  between,
  distinct,
  fields,
  list,
  literal,
  mapped,
  nullable,
  type Parser,
  reader,
  string,
  that,
  where,
} from '../shared/schema.ts';

export const TOWN_MOVES = ['stay', 'stroll'] as const;
export type TownMoves = (typeof TOWN_MOVES)[number];

/** Players see only the face and hear the lines. */
export type Townsperson = {
  id: string;
  name: string;
  role: string;
  portrait: string | null;
  profile: string;
  moves: TownMoves;
  lines: readonly string[];
};

export type TalkLine = { who: string; text: string };

export type Town = {
  people: readonly Townsperson[];
  talks: readonly (readonly TalkLine[])[];
};

export const EMPTY_TOWN: Town = { people: [], talks: [] };

export const MAX_TOWNSFOLK = 12;
export const MAX_TOWN_LINES = 4;
const MAX_TALKS = 8;
const MAX_TALK_LINES = 4;
const MIN_TALK_LINES = 2;
export const MAX_PROFILE_LENGTH = 300;
export const MAX_ROLE_LENGTH = 60;
export const MAX_SAID_LENGTH = 120;

const ID_PREFIX = 'vecino-';
const TOWNSPERSON_ID = /^vecino-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const PORTRAIT = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const townspersonId = (uuid: string): string => `${ID_PREFIX}${uuid}`;

export const isTownspersonId = (value: unknown): value is string =>
  typeof value === 'string' && TOWNSPERSON_ID.test(value);

const isPortrait = (value: unknown): value is string =>
  typeof value === 'string' && PORTRAIT.test(value);

export const oneLine = (text: string, max: number): string =>
  [...removeUncleanText(text.replace(/\s+/g, ' ')).trim()].slice(0, max).join('').trimEnd();

const line =
  (max: number): Parser<string> =>
  (value) =>
    oneLine(string(value), max);

const lines: Parser<string[]> = (value) =>
  list(line(MAX_SAID_LENGTH))(value)
    .filter((text) => text !== '')
    .slice(0, MAX_TOWN_LINES);

const person: Parser<Townsperson> = fields({
  id: that(isTownspersonId),
  name: where(line(MAX_LABEL_LENGTH), (name) => name !== ''),
  role: line(MAX_ROLE_LENGTH),
  portrait: nullable(that(isPortrait)),
  profile: line(MAX_PROFILE_LENGTH),
  moves: literal(...TOWN_MOVES),
  lines,
});

export const talksAmong = (
  people: readonly Pick<Townsperson, 'id'>[],
  talks: readonly (readonly TalkLine[])[],
): TalkLine[][] =>
  talks
    .map((talk) =>
      talk
        .filter(({ who, text }) => text !== '' && people.some(({ id }) => id === who))
        .slice(0, MAX_TALK_LINES),
    )
    .filter((talk) => talk.length >= MIN_TALK_LINES)
    .slice(0, MAX_TALKS);

export const townsfolk: Parser<Townsperson[]> = distinct(
  between(0, MAX_TOWNSFOLK, person),
  ({ id }) => id,
);

const town: Parser<Town> = mapped(
  fields({
    people: townsfolk,
    talks: list(list(fields({ who: string, text: line(MAX_SAID_LENGTH) }))),
  }),
  ({ people, talks }) => ({ people, talks: talksAmong(people, talks) }),
);

/** Null when invalid; a text too long is cut, never refused. */
export const parseTown = reader(town);

export const withoutPerson = ({ people, talks }: Town, id: string): Town => {
  const left = people.filter((someone) => someone.id !== id);
  return { people: left, talks: talksAmong(left, talks) };
};

/** Sent as `action` to the `gm` function to ask for the people of a place instead of a turn. */
export const DRAFT_TOWN_ACTION = 'draft-town';

const MAX_CAST = 40;

/** A list too long is cut, never refused. */
export const castNames: Parser<string[]> = (value) =>
  list(line(MAX_LABEL_LENGTH))(value)
    .filter((name) => name !== '')
    .slice(0, MAX_CAST);

/** In characters; the screen and the server check the same limit. */
export const MAX_TOWN_REQUEST_LENGTH = 400;

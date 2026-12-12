import type { BoardToken } from '../../domain/board/BoardToken';
import { SIZE_CATEGORIES, TOKEN_SIDES } from '../../domain/board/GridMap';
import {
  boolean,
  integer,
  list,
  literal,
  Mismatch,
  nullable,
  type Parser,
  readOrNull,
  shape,
  string,
} from '../character/schema';
import type { DoorAnswer, MoveAnswer } from './BoardGateway';

/** Only ever read through `nullable`, which has already let null through. */
const lightOf: Parser<Record<string, unknown>> = (value) => {
  if (typeof value !== 'object' || Array.isArray(value)) throw new Mismatch();
  return value as Record<string, unknown>;
};

const token: Parser<BoardToken> = shape({
  id: string,
  side: literal(...TOKEN_SIDES),
  ownerId: nullable(string),
  characterId: nullable(string),
  x: integer,
  y: integer,
  size: integer,
  category: literal(...SIZE_CATEGORIES),
  label: string,
  speedFeet: integer,
  light: nullable(lightOf),
  visibleToParty: boolean,
  hidden: boolean,
});

const moveAnswer = shape({ version: integer, cost: integer, tokens: list(token) });

const doorAnswer = shape({
  version: integer,
  edge: shape({ axis: literal('horizontal', 'vertical'), index: integer }),
  state: literal('open', 'closed'),
});

/** The answer of a move as the function sends it, or null if it is not exactly that. */
export const moveAnswerFromJson = (raw: unknown): MoveAnswer | null => readOrNull(moveAnswer, raw);

export const doorAnswerFromJson = (raw: unknown): DoorAnswer | null => readOrNull(doorAnswer, raw);

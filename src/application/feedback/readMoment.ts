import {
  dictionary,
  fields,
  integer,
  list,
  nullable,
  optional,
  reader,
  string,
} from '../../domain/shared/schema';
import type { ViewAnswer } from '../board/BoardGateway';
import { viewAnswerFromJson } from '../board/boardAnswers';
import { gameEventFromRow } from '../gamelog/GameEvent';
import type { SeenCall, SeenError } from './recorder';

const anything = (value: unknown): unknown => value;

const readStored = reader(
  fields({
    path: string,
    version: string,
    browser: string,
    at: string,
    screen: fields({ width: integer, height: integer }),
    calls: list(
      fields({
        at: string,
        what: string,
        action: nullable(string),
        status: integer,
        ms: integer,
        error: nullable(string),
      }),
    ),
    errors: list(fields({ at: string, text: string })),
    board: anything,
    combat: anything,
    lines: optional(list(dictionary(anything)), []),
  }),
);

export type ToldMoment = {
  path: string;
  version: string;
  browser: string;
  at: string;
  screen: { width: number; height: number };
  calls: readonly SeenCall[];
  errors: readonly SeenError[];
  /** Null away from a table, or when it did not fit. */
  view: ViewAnswer | null;
  round: number | null;
  /** The newest last. */
  diary: readonly { seq: number; text: string }[];
};

const readRound = reader(fields({ round: integer }));
const readCombat = reader(fields({ combat: anything }));

function lineOf(row: unknown): { seq: number; text: string }[] {
  const event = gameEventFromRow(row);
  if (!event) return [];
  const { kind, ...rest } = event.content;
  const words = 'text' in rest ? rest.text : JSON.stringify(rest);
  return [{ seq: event.seq, text: `${kind}: ${words}` }];
}

/** Null when nothing was sent, or when it cannot be read. */
export function readMoment(stored: unknown): ToldMoment | null {
  const moment = readStored(stored);
  if (!moment) return null;
  const { board, combat, lines, ...told } = moment;
  return {
    ...told,
    view: viewAnswerFromJson(board),
    round: readRound(readCombat(combat)?.combat)?.round ?? null,
    diary: lines.flatMap(lineOf),
  };
}

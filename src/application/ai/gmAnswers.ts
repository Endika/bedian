import {
  boolean,
  dictionary,
  filled,
  integer,
  isObject,
  list,
  literal,
  Mismatch,
  nullable,
  type Parser,
  reader,
  shape,
  string,
  tagged,
  that,
} from '../../domain/shared/schema';
import type { GmToolReport, GmTurnAnswer } from './GmGateway';
import type { NarrationBlock } from './narration';

const scalar: Parser<string | number | boolean | null> = (value) => {
  if (value === null || ['string', 'number', 'boolean'].includes(typeof value)) {
    return value as string | number | boolean | null;
  }
  throw new Mismatch();
};

const only = <T extends boolean>(expected: T) =>
  that((value: unknown): value is T => value === expected);

const told = { id: string, name: nullable(string), data: dictionary(scalar) };
const succeeded = shape({ ...told, ok: only(true) });
const failed = shape({ ...told, ok: only(false), code: string });

const report: Parser<GmToolReport> = (value) =>
  isObject(value) && value.ok === true ? succeeded(value) : failed(value);

export const toolReports: Parser<GmToolReport[]> = list(report);

const answer: Parser<GmTurnAnswer> = shape({
  actor: literal('ia'),
  steps: integer,
  stop: literal(
    'done',
    'max_steps',
    'time_budget',
    'unavailable',
    'out_of_budget',
    'invalid_reply',
    'timeout',
  ),
  blocks: list(
    tagged<NarrationBlock>('kind', {
      narration: shape({ kind: literal('narration'), text: string }),
      speech: shape({ kind: literal('speech'), speakerId: string, text: string }),
    }),
  ),
  spoke: list(shape({ type: literal('Spoke'), speakerId: string, text: string })),
  tools: toolReports,
  refused: boolean,
});

/** The answer of a turn as the function sends it, or null if it is not exactly that; an older function sends no `refused`, which is false. */
export const gmAnswerFromJson = reader(filled({ refused: false }, answer));

import {
  boolean,
  dictionary,
  integer,
  list,
  literal,
  Mismatch,
  nullable,
  type Parser,
  readOrNull,
  shape,
  string,
  tagged,
} from '../../domain/shared/schema';
import type { GmToolReport, GmTurnAnswer } from './GmGateway';
import type { NarrationBlock } from './narration';

const scalar: Parser<string | number | boolean | null> = (value) => {
  if (value === null || ['string', 'number', 'boolean'].includes(typeof value)) {
    return value as string | number | boolean | null;
  }
  throw new Mismatch();
};

const flag =
  <T extends boolean>(expected: T): Parser<T> =>
  (value) => {
    if (value !== expected) throw new Mismatch();
    return expected;
  };

const succeeded = shape({
  id: string,
  name: nullable(string),
  ok: flag(true),
  data: dictionary(scalar),
});

const failed = shape({
  id: string,
  name: nullable(string),
  ok: flag(false),
  code: string,
  data: dictionary(scalar),
});

const report: Parser<GmToolReport> = (value) =>
  (value as { ok?: unknown } | null)?.ok === true ? succeeded(value) : failed(value);

export const toolReports: Parser<GmToolReport[]> = list(report);

const answer = shape({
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
});

const withRefused: Parser<GmTurnAnswer> = (value) => {
  if (typeof value !== 'object' || value === null) throw new Mismatch();
  const { refused = false, ...rest } = value as Record<string, unknown>;
  return { ...answer(rest), refused: boolean(refused) };
};

/** The answer of a turn as the function sends it, or null if it is not exactly that; an older function sends no `refused`, which is false. */
export const gmAnswerFromJson = (raw: unknown): GmTurnAnswer | null => readOrNull(withRefused, raw);

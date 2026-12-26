// Generated from src/application/ai/sessionSummary.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AiErrorCode } from './GameMasterAI.ts';
import { buildMergePrompt, buildPartPrompt } from './sessionSummaryPrompt.ts';
import { type Reader, type SessionLine, transcriptOf } from './sessionTranscript.ts';
import type { BudgetScope, TextModel, TextRequest } from './TextModel.ts';

/** In characters: about 13 000 tokens of input. */
export const PART_CHARS = 40_000;

/** Per reader, so a session costs at most 14 calls; a longer one is left for the game master. */
export const MAX_PARTS = 6;

/**
 * So a summary does not eat the rate limit of a playing table. 14 calls go in four rounds; at 30 s
 * each they end within 120 s, inside the 150 s the work is held for.
 */
export const MAX_CALLS_AT_ONCE = 4;

/** The table keeps 8 000 characters. */
export const SUMMARY_LIMIT = 3_000;

export type SummaryFailure = AiErrorCode | 'too_long';

export type SummaryOutcome =
  | { ok: true; summary: string | null; summaryGm: string | null }
  | { ok: false; error: SummaryFailure; scope?: BudgetScope };

export type SessionTranscripts = {
  group: readonly SessionLine[];
  gm: readonly SessionLine[];
};

type Written = { ok: true; text: string | null } | Extract<SummaryOutcome, { ok: false }>;

/** A line too long alone still has a run of its own. */
export function partsOf(lines: readonly string[]): string[][] {
  const parts: string[][] = [];
  let size = 0;
  for (const line of lines) {
    const cost = line.length + 1;
    if (parts.length === 0 || size + cost > PART_CHARS) {
      parts.push([]);
      size = 0;
    }
    (parts[parts.length - 1] as string[]).push(line);
    size += cost;
  }
  return parts;
}

/** Cut at the last sentence, or else the last word. */
export function cutSummary(text: string): string {
  const letters = Array.from(text);
  if (letters.length <= SUMMARY_LIMIT) return text;
  const head = letters.slice(0, SUMMARY_LIMIT).join('');
  const sentences = /[\s\S]*[.!?](?=\s|$)/.exec(head);
  return sentences ? sentences[0] : `${head.replace(/\s*\S*$/, '')}…`;
}

type Ask = (prompt: TextRequest) => Promise<Written>;

/** No call goes out once one has failed: the session is left without summaries anyway. */
function callsOf(model: TextModel): Ask {
  let running = 0;
  let failure: Extract<Written, { ok: false }> | null = null;
  const waiting: (() => void)[] = [];
  const next = () => waiting.shift()?.();
  return async (prompt) => {
    while (running >= MAX_CALLS_AT_ONCE)
      await new Promise<void>((resolve) => waiting.push(resolve));
    if (failure !== null) {
      next();
      return failure;
    }
    running += 1;
    const done = await complete(model, prompt);
    running -= 1;
    if (!done.ok) failure = done;
    next();
    return done;
  };
}

async function complete(model: TextModel, prompt: TextRequest): Promise<Written> {
  const answer = await model.complete(prompt);
  if (!answer.ok) {
    return answer.scope === undefined
      ? { ok: false, error: answer.error }
      : { ok: false, error: answer.error, scope: answer.scope };
  }
  const text = answer.text.trim();
  return text === '' ? { ok: false, error: 'invalid_reply' } : { ok: true, text: cutSummary(text) };
}

async function write(ask: Ask, reader: Reader, parts: string[][]): Promise<Written> {
  if (parts.length === 0) return { ok: true, text: null };
  if (parts.length === 1) return ask(buildPartPrompt(reader, parts[0] as string[], null));
  const written = await Promise.all(
    parts.map((lines, index) =>
      ask(buildPartPrompt(reader, lines, { number: index + 1, of: parts.length })),
    ),
  );
  // `ask` answers a call after a failure with that failure.
  return ask(
    buildMergePrompt(
      reader,
      written.map((part) => (part as { text: string }).text),
    ),
  );
}

/**
 * Neither summary is made from the other. A reader with nothing to read gets no call. Over
 * `MAX_PARTS` no call is made. If any call fails, neither summary is kept.
 */
export async function summariseSession(
  deps: { model: TextModel },
  input: SessionTranscripts,
): Promise<SummaryOutcome> {
  const group = partsOf(transcriptOf('group', input.group));
  const gm = partsOf(transcriptOf('gm', input.gm));
  if (group.length > MAX_PARTS || gm.length > MAX_PARTS) return { ok: false, error: 'too_long' };
  const ask = callsOf(deps.model);
  const [forGroup, forGm] = await Promise.all([write(ask, 'group', group), write(ask, 'gm', gm)]);
  if (!forGroup.ok) return forGroup;
  if (!forGm.ok) return forGm;
  return { ok: true, summary: forGroup.text, summaryGm: forGm.text };
}

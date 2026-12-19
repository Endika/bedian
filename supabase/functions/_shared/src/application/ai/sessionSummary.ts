// Generated from src/application/ai/sessionSummary.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AiErrorCode } from './GameMasterAI.ts';
import { buildMergePrompt, buildPartPrompt } from './sessionSummaryPrompt.ts';
import { type Reader, type SessionLine, transcriptOf } from './sessionTranscript.ts';
import type { BudgetScope, TextModel, TextRequest } from './TextModel.ts';

/** How much of a transcript goes in one call, in characters: about 10 000 tokens of input. */
export const PART_CHARS = 30_000;

/**
 * A reader is read in at most this many parts, so a session costs at most two readers of this many calls
 * and one more each to join them. A session longer than that is not summarised by the model: it would
 * cost more than a summary is worth, and the game master can write it.
 */
export const MAX_PARTS = 8;

/** What the table keeps is 8 000 characters; a summary asked to be about 1 200 is cut past this. */
export const SUMMARY_LIMIT = 3_000;

export type SummaryFailure = AiErrorCode | 'too_long';

export type SummaryOutcome =
  | { ok: true; summary: string | null; summaryGm: string | null }
  | { ok: false; error: SummaryFailure; scope?: BudgetScope };

export type SessionTranscripts = {
  /** The lines the group may read. */
  group: readonly SessionLine[];
  /** All the lines. */
  gm: readonly SessionLine[];
};

type Written = { ok: true; text: string | null } | Extract<SummaryOutcome, { ok: false }>;

/** The lines in runs that fit a call, in order; a line that is alone too long still has a run of its own. */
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

/** A summary that came back too long is cut at the end of its last sentence, or failing that of its last word. */
export function cutSummary(text: string): string {
  const letters = Array.from(text);
  if (letters.length <= SUMMARY_LIMIT) return text;
  const head = letters.slice(0, SUMMARY_LIMIT).join('');
  const sentences = /^[\s\S]*[.!?](?=\s|$)/.exec(head);
  return sentences ? sentences[0] : `${head.replace(/\s*\S*$/, '')}…`;
}

async function ask(model: TextModel, prompt: TextRequest): Promise<Written> {
  const answer = await model.complete(prompt);
  if (!answer.ok) {
    return answer.scope === undefined
      ? { ok: false, error: answer.error }
      : { ok: false, error: answer.error, scope: answer.scope };
  }
  const text = answer.text.trim();
  return text === '' ? { ok: false, error: 'invalid_reply' } : { ok: true, text: cutSummary(text) };
}

/** One summary for a reader: a call if the transcript fits one, otherwise one for each part and one to join them. */
async function write(model: TextModel, reader: Reader, parts: string[][]): Promise<Written> {
  if (parts.length === 0) return { ok: true, text: null };
  if (parts.length === 1) return ask(model, buildPartPrompt(reader, parts[0] as string[], null));
  const written = await Promise.all(
    parts.map((lines, index) =>
      ask(model, buildPartPrompt(reader, lines, { number: index + 1, of: parts.length })),
    ),
  );
  const texts: string[] = [];
  for (const part of written) {
    if (!part.ok) return part;
    texts.push(part.text as string);
  }
  return ask(model, buildMergePrompt(reader, texts));
}

/**
 * Writes the two summaries of a closed session, each in its own calls and only from what its reader may
 * read: the one for the group from the lines for everyone, the one for the game master from all of them. The
 * one is never made from the other. A reader with nothing to read gets no call and no text. A session that
 * would take more than `MAX_PARTS` parts for a reader makes no call at all. If any call fails the session has
 * no summaries: the one that was written is not kept without the other.
 */
export async function summariseSession(
  deps: { model: TextModel },
  input: SessionTranscripts,
): Promise<SummaryOutcome> {
  const group = partsOf(transcriptOf('group', input.group));
  const gm = partsOf(transcriptOf('gm', input.gm));
  if (group.length > MAX_PARTS || gm.length > MAX_PARTS) return { ok: false, error: 'too_long' };
  const [forGroup, forGm] = await Promise.all([
    write(deps.model, 'group', group),
    write(deps.model, 'gm', gm),
  ]);
  if (!forGroup.ok) return forGroup;
  if (!forGm.ok) return forGm;
  return { ok: true, summary: forGroup.text, summaryGm: forGm.text };
}

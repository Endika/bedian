// Generated from src/application/ai/sessionNotes.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { cutSummary } from './sessionSummary.ts';
import { buildNotesPrompt } from './sessionSummaryPrompt.ts';
import { type SessionLine, transcriptOf } from './sessionTranscript.ts';
import type { TextModel } from './TextModel.ts';

/** Null when the model does not answer; lines that tell nothing make no call. */
export async function writeNotes(
  deps: { model: TextModel },
  input: { notes: string; lines: readonly SessionLine[] },
): Promise<string | null> {
  const told = transcriptOf('gm', input.lines);
  if (told.length === 0) return input.notes;
  const answer = await deps.model.complete(buildNotesPrompt(input.notes, told));
  const text = answer.ok ? answer.text.trim() : '';
  return text === '' ? null : cutSummary(text);
}

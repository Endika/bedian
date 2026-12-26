import { cutSummary } from './sessionSummary';
import { buildNotesPrompt } from './sessionSummaryPrompt';
import { type SessionLine, transcriptOf } from './sessionTranscript';
import type { TextModel } from './TextModel';

/**
 * The notes of the session that is being played, for the game master only: the ones before with what `lines` add to
 * them. Null when the model does not answer; lines that tell nothing leave the notes as they were, with no call.
 */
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

import type { PublishedNarration } from '../ai/proposals';
import { speakerOf } from '../ai/proposalText';
import type { ChatLine } from './chatLines';

/** A line of the chat with the key that tells it apart from the others. */
export type TimelineEntry = { key: string; line: ChatLine };

const entriesOf = (narration: PublishedNarration): readonly TimelineEntry[] =>
  narration.blocks.map((block, index) => {
    const base = {
      seq: 0,
      who: speakerOf(block, narration.names),
      createdAt: narration.createdAt,
      by: { actor: { kind: 'ai_gm' } as const },
    };
    return {
      key: `narration:${narration.id}:${index}`,
      line:
        block.kind === 'speech'
          ? {
              ...base,
              by: { ...base.by, tokenId: block.speakerId },
              kind: 'speech',
              text: block.text,
            }
          : { ...base, kind: 'narration', text: block.text },
    };
  });

/**
 * The one list of the chat: the lines of the record, in the order they have, and among them the
 * narrations that were published before the record held them, each at the instant it was published.
 * What was written at the same instant as a narration comes first.
 */
export function toTimeline(
  lines: readonly ChatLine[],
  narrations: readonly PublishedNarration[],
): readonly TimelineEntry[] {
  const waiting = narrations
    .flatMap(entriesOf)
    .sort((a, b) => Date.parse(a.line.createdAt) - Date.parse(b.line.createdAt));
  const merged: TimelineEntry[] = [];
  for (const line of lines) {
    while (waiting[0] && Date.parse(waiting[0].line.createdAt) < Date.parse(line.createdAt)) {
      merged.push(waiting.shift() as TimelineEntry);
    }
    merged.push({ key: `event:${line.seq}`, line });
  }
  return [...merged, ...waiting];
}

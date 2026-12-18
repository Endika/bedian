import type { ChatLine } from './chatLines';

/** A line of the chat with the key that tells it apart from the others. */
export type TimelineEntry = { key: string; line: ChatLine };

/** The one list of the chat: the lines of the record, in the order they have. */
export function toTimeline(lines: readonly ChatLine[]): readonly TimelineEntry[] {
  return lines.map((line) => ({ key: `event:${line.seq}`, line }));
}

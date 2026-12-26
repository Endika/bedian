import type { ChatLine } from './chatLines';

export type TimelineEntry = { key: string; line: ChatLine };

export function toTimeline(lines: readonly ChatLine[]): readonly TimelineEntry[] {
  return lines.map((line) => ({ key: `event:${line.seq}`, line }));
}

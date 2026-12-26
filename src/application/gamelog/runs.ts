import type { ChatItem } from './days';
import type { TimelineEntry } from './timeline';

/** A run is a fight's consecutive lines told in one. */
export type StoryItem = ChatItem | { kind: 'run'; key: string; entries: readonly TimelineEntry[] };

const folds = ({ line }: TimelineEntry): boolean =>
  // Stryker disable next-line ConditionalExpression: equivalent, only the lines of a fight have a gist
  line.kind === 'combat' && line.gist !== undefined;

export function foldRuns(items: readonly ChatItem[]): readonly StoryItem[] {
  const told: StoryItem[] = [];
  let run: TimelineEntry[] | null = null;
  for (const item of items) {
    if (item.kind === 'day' || !folds(item.entry)) {
      run = null;
      told.push(item);
    } else if (run === null) {
      run = [item.entry];
      told.push({ kind: 'run', key: `run:${item.key}`, entries: run });
    } else {
      run.push(item.entry);
    }
  }
  return told;
}

export const holds = (item: StoryItem, seq: number): boolean =>
  item.kind === 'line'
    ? item.entry.line.seq === seq
    : item.kind === 'run' && item.entries.some(({ line }) => line.seq === seq);

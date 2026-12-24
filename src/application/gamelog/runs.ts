import type { ChatItem } from './days';
import type { TimelineEntry } from './timeline';

/** What the chat lists once the numbers of a fight are put together: a run is what happened in a row, told in one line. */
export type StoryItem = ChatItem | { kind: 'run'; key: string; entries: readonly TimelineEntry[] };

const folds = ({ line }: TimelineEntry): boolean =>
  // Stryker disable next-line ConditionalExpression: equivalent, only the lines of a fight have a gist
  line.kind === 'combat' && line.gist !== undefined;

/** The items with the lines of a fight that come in a row as one run, and the rest as they are. */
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

/** Whether an item tells the line with that number. */
export const holds = (item: StoryItem, seq: number): boolean =>
  item.kind === 'line'
    ? item.entry.line.seq === seq
    : item.kind === 'run' && item.entries.some(({ line }) => line.seq === seq);

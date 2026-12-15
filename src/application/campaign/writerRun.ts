import type { WriterFailure, WriterResult } from './dossier/CampaignWriter';

export type RunOutcome<T> =
  | { kind: 'done'; value: T }
  | { kind: 'failed'; failure: WriterFailure }
  /** The person cancelled while the writer worked: its answer, whatever it was, is dropped. */
  | { kind: 'ignored' };

/**
 * One request at a time. Cancelling frees the table to ask again, but cannot stop the writer: the
 * server keeps working and spending, and what it answers is dropped.
 */
export function createWriterRun<Input, Value>(ask: (input: Input) => Promise<WriterResult<Value>>) {
  let current: object | null = null;
  return {
    get busy(): boolean {
      return current !== null;
    },
    /** `null` when a request is already running. */
    async start(input: Input): Promise<RunOutcome<Value> | null> {
      if (current !== null) return null;
      const mine = {};
      current = mine;
      const result = await ask(input);
      if (current !== mine) return { kind: 'ignored' };
      current = null;
      return result.ok
        ? { kind: 'done', value: result.value }
        : { kind: 'failed', failure: result };
    },
    cancel(): void {
      current = null;
    },
  };
}

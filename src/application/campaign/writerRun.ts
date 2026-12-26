import type { WriterFailure, WriterResult } from './dossier/CampaignWriter';

export type RunOutcome<T> =
  | { kind: 'done'; value: T }
  | { kind: 'failed'; failure: WriterFailure }
  /** The person cancelled: the answer is dropped. */
  | { kind: 'ignored' };

/** Cancelling cannot stop the writer: the server keeps working and spending. */
export function createWriterRun<Input, Value>(ask: (input: Input) => Promise<WriterResult<Value>>) {
  let current: object | null = null;
  return {
    get busy(): boolean {
      return current !== null;
    },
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

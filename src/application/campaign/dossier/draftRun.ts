import type { Dossier } from '../../../domain/campaign/dossier/Dossier';
import type { CampaignWriter, WriterFailure } from './CampaignWriter';
import type { DraftInput } from './draftForm';

export type DraftOutcome =
  | { kind: 'drafted'; dossier: Dossier }
  | { kind: 'failed'; failure: WriterFailure }
  /** The person cancelled while the writer worked: its answer, whatever it was, is dropped. */
  | { kind: 'ignored' };

/**
 * One request at a time. Cancelling frees the table to ask again, but cannot stop the writer: the
 * server keeps working and spending, and what it answers is dropped.
 */
export function createDraftRun(writer: CampaignWriter, campaignId: string) {
  let current: object | null = null;
  return {
    get busy(): boolean {
      return current !== null;
    },
    /** `null` when a request is already running. */
    async start(input: DraftInput): Promise<DraftOutcome | null> {
      if (current !== null) return null;
      const mine = {};
      current = mine;
      const result = await writer.draft({ campaignId, ...input });
      if (current !== mine) return { kind: 'ignored' };
      current = null;
      return result.ok
        ? { kind: 'drafted', dossier: result.value }
        : { kind: 'failed', failure: result };
    },
    cancel(): void {
      current = null;
    },
  };
}

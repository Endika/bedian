import type { Dossier } from '../../../domain/campaign/dossier/Dossier';
import type { CampaignWriter, WriterFailure } from './CampaignWriter';
import type { DraftInput } from './draftForm';
import { createRun } from './writerRun';

export type DraftOutcome =
  | { kind: 'drafted'; dossier: Dossier }
  | { kind: 'failed'; failure: WriterFailure }
  /** The person cancelled while the writer worked: its answer, whatever it was, is dropped. */
  | { kind: 'ignored' };

/** The requests for a dossier of one campaign, one at a time (see `createRun`). */
export function createDraftRun(writer: CampaignWriter, campaignId: string) {
  const run = createRun((input: DraftInput) => writer.draft({ campaignId, ...input }));
  return {
    get busy(): boolean {
      return run.busy;
    },
    /** `null` when a request is already running. */
    async start(input: DraftInput): Promise<DraftOutcome | null> {
      const outcome = await run.start(input);
      return outcome?.kind === 'done' ? { kind: 'drafted', dossier: outcome.value } : outcome;
    },
    cancel: run.cancel,
  };
}

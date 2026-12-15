import type { Dossier } from '../../../domain/campaign/dossier/Dossier';
import { createWriterRun } from '../writerRun';
import type { CampaignWriter, WriterFailure } from './CampaignWriter';
import type { DraftInput } from './draftForm';

export type DraftOutcome =
  | { kind: 'drafted'; dossier: Dossier }
  | { kind: 'failed'; failure: WriterFailure }
  | { kind: 'ignored' };

/** The writer's requests for the dossier of one campaign, one at a time. */
export function createDraftRun(writer: CampaignWriter, campaignId: string) {
  const run = createWriterRun((input: DraftInput) => writer.draft({ campaignId, ...input }));
  return {
    get busy(): boolean {
      return run.busy;
    },
    /** `null` when a request is already running. */
    async start(input: DraftInput): Promise<DraftOutcome | null> {
      const outcome = await run.start(input);
      if (outcome === null || outcome.kind !== 'done') return outcome;
      return { kind: 'drafted', dossier: outcome.value };
    },
    cancel: run.cancel,
  };
}

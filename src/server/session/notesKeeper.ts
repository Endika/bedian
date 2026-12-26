import type { TextModelPort } from '../ai/dossierPorts';
import { createMeteredModel, type MeteredModelDeps } from '../ai/meteredModel';
import type { NotesStore, SummaryLines } from './ports';
import { SUMMARY_ESTIMATE_MICROUSD } from './summaryHandler';

export type NotesKeeperDeps<Line> = Omit<MeteredModelDeps, 'estimateMicrousd'> & {
  store: NotesStore;
  lines: SummaryLines<Line>;
  leaseSeconds: number;
  /** Writes the notes again with the new lines, or null when the model does not; the application layer's `writeNotes`. */
  write(
    model: TextModelPort,
    input: { notes: string; lines: readonly Line[] },
  ): Promise<string | null>;
};

/**
 * Brings the notes of the open session of a table up to date when enough was said since the last ones, on the budget of
 * its owner. It never throws, for nobody waits for it: a work that fails is logged and taken again when its lease runs out.
 */
export function createNotesKeeper<Line>(deps: NotesKeeperDeps<Line>) {
  return async (userId: string, campaignId: string): Promise<void> => {
    try {
      const claim = await deps.store.claim(campaignId, deps.leaseSeconds);
      if (claim === null) return;
      const lines = await deps.lines.load(campaignId, claim.fromSeq, claim.toSeq, 'gm');
      const model = createMeteredModel(
        { ...deps, estimateMicrousd: SUMMARY_ESTIMATE_MICROUSD },
        { userId, campaignId },
      );
      const text = await deps.write(model, { notes: claim.notes, lines });
      if (text === null) deps.log('notes_failed');
      else await deps.store.finish(claim, text);
    } catch {
      deps.log('notes_threw');
    }
  };
}

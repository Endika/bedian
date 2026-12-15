import type { GeneratedMap } from '../../campaign/dossier/CampaignWriter';
import { type DraftStore, NEVER_SAVED } from './draftStore';

/**
 * Keeps a map the AI drew as the local draft of a map that is not stored yet, so that the editor
 * opens it as `id`, unsaved. False when the browser refuses to keep it.
 */
export const keepGeneratedMap = (
  drafts: DraftStore,
  { name, map }: GeneratedMap,
  id: string,
): boolean => drafts.save(id, { name, map, baseUpdatedAt: NEVER_SAVED });

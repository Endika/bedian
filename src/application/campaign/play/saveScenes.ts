import type { Dossier } from '../../../domain/campaign/dossier/Dossier';
import type { DossierRepository } from '../dossier/DossierRepository';
import { dossierErrorMessage } from '../dossier/dossierMessages';

export type SceneSave = { ok: true; version: number } | { ok: false; message: string };

/** Keeps the dossier the play screen changed, at the version it read; a refusal says why in words. */
export async function saveScenes(
  dossiers: DossierRepository,
  campaignId: string,
  dossier: Dossier,
  version: number,
): Promise<SceneSave> {
  const saved = await dossiers.save(campaignId, dossier, version);
  return saved.ok
    ? { ok: true, version: saved.value }
    : { ok: false, message: dossierErrorMessage(saved.error) };
}

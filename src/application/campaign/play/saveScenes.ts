import type { Dossier } from '../../../domain/campaign/dossier/Dossier';
import { parseDossier } from '../../../domain/campaign/dossier/parseDossier';
import type { DossierRepository } from '../dossier/DossierRepository';
import { dossierErrorMessage } from '../dossier/dossierMessages';

export type SceneSave = { ok: true; version: number } | { ok: false; message: string };

/** Why the dossier could not be kept as it is, in words, or null if it can: so nothing is made for it before that is known. */
export function sceneProblem(dossier: Dossier): string | null {
  return parseDossier(dossier).ok ? null : dossierErrorMessage('invalid');
}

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

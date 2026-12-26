import type { Dossier } from '../../../domain/campaign/dossier/Dossier';
import { parseDossier } from '../../../domain/campaign/dossier/parseDossier';
import type { DossierRepository } from '../dossier/DossierRepository';
import { dossierErrorMessage } from '../dossier/dossierMessages';

export type SceneSave = { ok: true; version: number } | { ok: false; message: string };

/** Asked first, so nothing is made for a dossier that cannot be kept. Null if it can. */
export function sceneProblem(dossier: Dossier): string | null {
  return parseDossier(dossier).ok ? null : dossierErrorMessage('invalid');
}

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

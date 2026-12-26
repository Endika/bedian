import type { Dossier } from '../../../domain/campaign/dossier/Dossier';
import {
  type DossierRepository,
  type DossierResult,
  NO_DOSSIER_VERSION,
} from './DossierRepository';

export async function overwriteDossier(
  dossiers: DossierRepository,
  campaignId: string,
  dossier: Dossier,
): Promise<DossierResult<number>> {
  const current = await dossiers.load(campaignId);
  if (!current.ok) return current;
  return dossiers.save(campaignId, dossier, current.value?.version ?? NO_DOSSIER_VERSION);
}

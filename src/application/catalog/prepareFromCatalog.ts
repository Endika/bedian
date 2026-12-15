import type { Dossier } from '../../domain/campaign/dossier/Dossier';
import type { CampaignAccess, CampaignStoreError } from '../campaign/CampaignAccess';
import { type DossierRepository, NO_DOSSIER_VERSION } from '../campaign/dossier/DossierRepository';

export type PreparedCampaign =
  | { kind: 'ready'; campaignId: string }
  /** The campaign exists but its dossier could not be saved, even after one more try. */
  | { kind: 'dossier_unsaved'; campaignId: string }
  | { kind: 'campaign_error'; error: CampaignStoreError };

/** Makes a campaign out of an adventure of the catalog and keeps its dossier, trying twice before giving up. */
export async function prepareFromCatalog(
  campaigns: CampaignAccess,
  dossiers: DossierRepository,
  entry: { title: string; dossier: Dossier },
): Promise<PreparedCampaign> {
  const created = await campaigns.create(entry.title);
  if (!created.ok) return { kind: 'campaign_error', error: created.error };
  const campaignId = created.value.id;
  let saved = await dossiers.save(campaignId, entry.dossier, NO_DOSSIER_VERSION);
  if (!saved.ok) saved = await dossiers.save(campaignId, entry.dossier, NO_DOSSIER_VERSION);
  return saved.ok ? { kind: 'ready', campaignId } : { kind: 'dossier_unsaved', campaignId };
}

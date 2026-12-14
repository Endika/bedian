import type { Dossier } from '../../../domain/campaign/dossier/Dossier';
import type { CampaignAccess, CampaignStoreError } from '../CampaignAccess';
import { type DossierError, type DossierRepository, NO_DOSSIER_VERSION } from './DossierRepository';

export type OpenedDossier =
  | {
      kind: 'ready';
      campaignTitle: string;
      dossier: Dossier | null;
      version: number;
      /** A dossier is stored but cannot be read; saving replaces it at `version`. */
      unreadable: boolean;
    }
  | { kind: 'not_gm'; campaignTitle: string }
  | { kind: 'campaign_error'; error: CampaignStoreError }
  | { kind: 'dossier_error'; error: DossierError };

/** What the dossier page needs: the campaign, whether the person runs it and, if they do, its dossier. */
export async function openDossier(
  campaigns: CampaignAccess,
  dossiers: DossierRepository,
  campaignId: string,
): Promise<OpenedDossier> {
  const mine = await campaigns.listMine();
  if (!mine.ok) return { kind: 'campaign_error', error: mine.error };
  const campaign = mine.value.find((summary) => summary.id === campaignId);
  if (!campaign) return { kind: 'campaign_error', error: 'forbidden' };
  if (campaign.role !== 'gm') return { kind: 'not_gm', campaignTitle: campaign.title };
  const stored = await dossiers.load(campaignId);
  if (!stored.ok) return { kind: 'dossier_error', error: stored.error };
  return {
    kind: 'ready',
    campaignTitle: campaign.title,
    dossier: stored.value?.dossier ?? null,
    version: stored.value?.version ?? NO_DOSSIER_VERSION,
    unreadable: stored.value !== null && stored.value.dossier === null,
  };
}

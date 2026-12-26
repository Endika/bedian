import type { Dossier } from '../../../domain/campaign/dossier/Dossier';
import {
  type CreatureName,
  type LinkedDossier,
  linkUnlinked,
} from '../../../domain/campaign/dossier/linkFoes';
import type { CampaignAccess, CampaignStoreError } from '../CampaignAccess';
import { type DossierError, type DossierRepository, NO_DOSSIER_VERSION } from './DossierRepository';

export type OpenedDossier =
  | {
      kind: 'ready';
      campaignTitle: string;
      stored: Dossier | null;
      dossier: Dossier | null;
      version: number;
      /** Stored but unreadable; saving replaces it at `version`. */
      unreadable: boolean;
      linked: readonly string[];
      linkSkipped: LinkedDossier['skipped'];
      cleaned: readonly string[];
    }
  | { kind: 'not_gm'; campaignTitle: string }
  | { kind: 'campaign_error'; error: CampaignStoreError }
  | { kind: 'dossier_error'; error: DossierError };

export type CreatureNames = () => Promise<readonly CreatureName[]>;

/** Without them the dossier still opens, unlinked. */
export async function creaturesOrNone(creatures: CreatureNames): Promise<readonly CreatureName[]> {
  try {
    return await creatures();
  } catch {
    return [];
  }
}

/**
 * The dossier only for who runs it; one that had links is left as is. Nothing is saved until the
 * game master saves.
 */
export async function openDossier(
  campaigns: CampaignAccess,
  dossiers: DossierRepository,
  campaignId: string,
  creatures: CreatureNames,
): Promise<OpenedDossier> {
  const mine = await campaigns.listMine();
  if (!mine.ok) return { kind: 'campaign_error', error: mine.error };
  const campaign = mine.value.find((summary) => summary.id === campaignId);
  if (!campaign) return { kind: 'campaign_error', error: 'forbidden' };
  if (campaign.role !== 'gm') return { kind: 'not_gm', campaignTitle: campaign.title };
  const stored = await dossiers.load(campaignId);
  if (!stored.ok) return { kind: 'dossier_error', error: stored.error };
  const opened = stored.value?.dossier ?? null;
  const cleaned = stored.value?.cleaned ?? [];
  const shown =
    opened &&
    (cleaned.length > 0
      ? { dossier: opened, linked: [], skipped: null }
      : linkUnlinked(opened, await creaturesOrNone(creatures)));
  return {
    kind: 'ready',
    campaignTitle: campaign.title,
    stored: opened,
    dossier: shown?.dossier ?? null,
    version: stored.value?.version ?? NO_DOSSIER_VERSION,
    unreadable: stored.value !== null && stored.value.dossier === null,
    linked: shown?.linked ?? [],
    linkSkipped: shown?.skipped ?? null,
    cleaned,
  };
}

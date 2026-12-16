import type { Dossier } from '../../../domain/campaign/dossier/Dossier';
import {
  type CreatureName,
  type LinkedDossier,
  linkLegacyDossier,
} from '../../../domain/campaign/dossier/linkLegacyDossier';
import type { CampaignAccess, CampaignStoreError } from '../CampaignAccess';
import { type DossierError, type DossierRepository, NO_DOSSIER_VERSION } from './DossierRepository';

export type OpenedDossier =
  | {
      kind: 'ready';
      campaignTitle: string;
      /** What is stored. */
      stored: Dossier | null;
      /** What is shown: the stored dossier, linked as far as its texts allow. */
      dossier: Dossier | null;
      version: number;
      /** A dossier is stored but cannot be read; saving replaces it at `version`. */
      unreadable: boolean;
      /** The paths of the links made to a dossier that had none; they are saved with the next save. */
      linked: readonly string[];
      /** Why the links were left out of a dossier that could have had them, if they were. */
      linkSkipped: LinkedDossier['skipped'];
      /** The paths of the links to places that were not there and were taken out on reading. */
      cleaned: readonly string[];
    }
  | { kind: 'not_gm'; campaignTitle: string }
  | { kind: 'campaign_error'; error: CampaignStoreError }
  | { kind: 'dossier_error'; error: DossierError };

/** The creatures of the compendium, to find the ones a dossier names. */
export type CreatureNames = () => Promise<readonly CreatureName[]>;

/** The creatures, or none when they cannot be had: a dossier is still opened, only without those links. */
export async function creaturesOrNone(creatures: CreatureNames): Promise<readonly CreatureName[]> {
  try {
    return await creatures();
  } catch {
    return [];
  }
}

/**
 * What the dossier page needs: the campaign, whether the person runs it and, if they do, its
 * dossier, linked as far as its texts allow (one that had links, even to places that were gone, is
 * left as it is). Nothing is saved: the links stay in the dossier until
 * the game master saves it.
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
  const legacy =
    opened &&
    (cleaned.length > 0
      ? { dossier: opened, linked: [], skipped: null }
      : linkLegacyDossier(opened, await creaturesOrNone(creatures)));
  return {
    kind: 'ready',
    campaignTitle: campaign.title,
    stored: opened,
    dossier: legacy?.dossier ?? null,
    version: stored.value?.version ?? NO_DOSSIER_VERSION,
    unreadable: stored.value !== null && stored.value.dossier === null,
    linked: legacy?.linked ?? [],
    linkSkipped: legacy?.skipped ?? null,
    cleaned,
  };
}

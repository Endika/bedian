import type { Dossier } from '../../../domain/campaign/dossier/Dossier';
import { type Foe, fitDossier, isTooHard, mostFor } from '../../../domain/campaign/dossier/fitFoes';
import type { ProfileSource } from '../../character/wizard/ProfileSource';
import type { CompendiumRepository } from '../../compendium/CompendiumRepository';
import type { DossierRepository } from '../dossier/DossierRepository';
import { dossierErrorMessage } from '../dossier/dossierMessages';
import type { EndingGateway } from './EndingGateway';

export type FitDeps = {
  readonly dossiers: Pick<DossierRepository, 'load' | 'save'>;
  readonly ending: Pick<EndingGateway, 'read'>;
  readonly compendium: Pick<CompendiumRepository, 'monsters'>;
  readonly profiles: ProfileSource;
};

/** How many of its fights are more than a hard one for the group. */
export type Hardness = {
  hard: number;
  fights: number;
  /** Null when it is saved. */
  adapt(): Promise<string | null>;
};

type Measured = { dossier: Dossier; version: number; bestiary: readonly Foe[]; most: number };

async function measure(deps: FitDeps, campaignId: string): Promise<Measured | null> {
  const [stored, table] = await Promise.all([
    deps.dossiers.load(campaignId),
    deps.ending.read(campaignId),
  ]);
  // Stryker disable next-line OptionalChaining: equivalent, what it would throw is caught as null
  if (!stored.ok || !stored.value?.dossier || !table.ok || table.value.party.length === 0) {
    return null;
  }
  const [{ encounterXpBudget }, { entries }] = await Promise.all([
    deps.profiles.load(),
    deps.compendium.monsters(),
  ]);
  const levels = table.value.party.map(({ level }) => level);
  return {
    dossier: stored.value.dossier,
    version: stored.value.version,
    bestiary: entries,
    most: mostFor(levels, encounterXpBudget),
  };
}

/** Null when no fight is too much, or when it cannot be told: the adventure starts all the same. */
export async function hardnessOf(deps: FitDeps, campaignId: string): Promise<Hardness | null> {
  const measured = await measure(deps, campaignId).catch(() => null);
  if (measured === null) return null;
  const { dossier, version, bestiary, most } = measured;
  const hard = dossier.encounters.filter((one) => isTooHard(one, bestiary, most)).length;
  if (hard === 0) return null;
  return {
    hard,
    fights: dossier.encounters.filter(({ foeList }) => foeList.length > 0).length,
    async adapt() {
      const fitted = fitDossier(dossier, bestiary, most);
      const saved = await deps.dossiers.save(campaignId, fitted, version);
      return saved.ok ? null : dossierErrorMessage(saved.error);
    },
  };
}

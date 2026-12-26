// Generated from src/domain/rules/profile/origins.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AbilityId, Size, Trait } from './basics.ts';
import type { GenderedName } from './classes.ts';
import type { EquipmentPackage, ItemReference } from './equipment.ts';
import type { FeatCategory } from './feats.ts';

/** Cantrips come at level 1. */
export interface GrantedSpell {
  readonly level: number;
  readonly spellId: string;
}

/** Lineage, ancestry or legacy. */
export interface LineageOption extends Trait {
  readonly spells: readonly GrantedSpell[];
}

/** Made when picking a species. */
export type SpeciesChoice =
  | {
      readonly kind: 'lineage';
      readonly id: string;
      readonly name: string;
      readonly options: readonly LineageOption[];
    }
  | {
      readonly kind: 'skill';
      readonly id: string;
      readonly name: string;
      readonly skillIds: readonly string[];
    }
  | {
      readonly kind: 'feat';
      readonly id: string;
      readonly name: string;
      readonly category: FeatCategory;
    };

/** In metres, as in the Spanish SRD. */
export interface Species {
  readonly id: string;
  readonly name: string;
  /** Invariable names repeat themselves. */
  readonly forms: GenderedName;
  readonly sizes: readonly Size[];
  readonly speed: number;
  readonly traits: readonly Trait[];
  /** Whatever the lineage. */
  readonly spells: readonly GrantedSpell[];
  readonly choices: readonly SpeciesChoice[];
}

export interface Background {
  readonly id: string;
  readonly name: string;
  readonly forms: GenderedName;
  readonly abilityOptions: readonly [AbilityId, AbilityId, AbilityId];
  readonly originFeat: string;
  /** For Magic Initiate: the class whose spell list it uses. */
  readonly originFeatOption: string | null;
  readonly skillProficiencies: readonly [string, string];
  readonly toolProficiency: ItemReference;
  readonly equipment: readonly EquipmentPackage[];
}

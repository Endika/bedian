// Generated from src/domain/rules/profile/origins.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AbilityId, Size, Trait } from './basics.ts';
import type { GenderedName } from './classes.ts';
import type { EquipmentPackage, ItemReference } from './equipment.ts';
import type { FeatCategory } from './feats.ts';

/** A spell a species or lineage gives from a character level on; cantrips come at level 1. */
export interface GrantedSpell {
  readonly level: number;
  readonly spellId: string;
}

/** A lineage, ancestry or legacy of a species; those that give spells list them. */
export interface LineageOption extends Trait {
  readonly spells: readonly GrantedSpell[];
}

/** A choice made when picking a species: a lineage or ancestry, a skill or a feat. */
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

/** Speed is in metres, as in the Spanish SRD. */
export interface Species {
  readonly id: string;
  readonly name: string;
  /** The name in the three grammatical forms; invariable names repeat themselves. */
  readonly forms: GenderedName;
  readonly sizes: readonly Size[];
  readonly speed: number;
  readonly traits: readonly Trait[];
  /** Spells every character of the species has, whatever its lineage. */
  readonly spells: readonly GrantedSpell[];
  readonly choices: readonly SpeciesChoice[];
}

export interface Background {
  readonly id: string;
  readonly name: string;
  readonly forms: GenderedName;
  readonly abilityOptions: readonly [AbilityId, AbilityId, AbilityId];
  readonly originFeat: string;
  /** Class whose spell list the origin feat uses (Magic Initiate), if it needs one. */
  readonly originFeatOption: string | null;
  readonly skillProficiencies: readonly [string, string];
  readonly toolProficiency: ItemReference;
  readonly equipment: readonly EquipmentPackage[];
}

export type AbilityId = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';

export interface Ability {
  readonly id: AbilityId;
  readonly name: string;
  readonly abbreviation: string;
}

export interface Skill {
  readonly id: string;
  readonly name: string;
  readonly ability: AbilityId;
}

export interface Money {
  readonly currencyId: string;
  readonly amount: number;
}

export interface Currency {
  readonly id: string;
  readonly name: string;
  readonly abbreviation: string;
  readonly valueInBase: number;
}

export interface Language {
  readonly id: string;
  readonly name: string;
  readonly rare: boolean;
}

/** A named rule with its text, such as a weapon property. */
export interface RuleTerm {
  readonly id: string;
  readonly name: string;
  readonly description: string;
}

export interface ItemCategory {
  readonly id: string;
  readonly name: string;
}

export interface Trait {
  readonly id: string;
  readonly name: string;
  readonly description: string;
}

export type Size = 'small' | 'medium';

/** A choice made when picking a species: a lineage or ancestry, a skill or a feat. */
export type SpeciesChoice =
  | {
      readonly kind: 'lineage';
      readonly id: string;
      readonly name: string;
      readonly options: readonly Trait[];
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
  readonly sizes: readonly Size[];
  readonly speed: number;
  readonly traits: readonly Trait[];
  readonly choices: readonly SpeciesChoice[];
}

/** A specific item, or any one item of a category (a gaming set, a holy symbol). */
export type ItemReference = { readonly itemId: string } | { readonly categoryId: string };

export type ItemStack = ItemReference & {
  readonly quantity: number;
  readonly note?: string;
};

/** One alternative of the starting equipment a class or background offers. */
export interface EquipmentPackage {
  readonly id: string;
  readonly items: readonly ItemStack[];
  readonly money: Money | null;
}

export interface Background {
  readonly id: string;
  readonly name: string;
  readonly abilityOptions: readonly [AbilityId, AbilityId, AbilityId];
  readonly originFeat: string;
  /** Class whose spell list the origin feat uses (Magic Initiate), if it needs one. */
  readonly originFeatOption: string | null;
  readonly skillProficiencies: readonly [string, string];
  readonly toolProficiency: ItemReference;
  readonly equipment: readonly EquipmentPackage[];
}

export type FeatCategory = 'origin' | 'general' | 'fighting-style';

export interface FeatPrerequisite {
  readonly minLevel: number | null;
  /** At least one of these abilities must reach the minimum score. */
  readonly abilityScore: {
    readonly abilities: readonly AbilityId[];
    readonly minimum: number;
  } | null;
  /** Class feature that must be had, by id. */
  readonly featureId: string | null;
}

export interface Feat {
  readonly id: string;
  readonly name: string;
  readonly category: FeatCategory;
  readonly prerequisite: FeatPrerequisite | null;
  readonly repeatable: boolean;
  readonly description: string;
}

export type SpellSchool =
  | 'abjuration'
  | 'conjuration'
  | 'divination'
  | 'enchantment'
  | 'evocation'
  | 'illusion'
  | 'necromancy'
  | 'transmutation';

export type SpellLevel = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export interface SpellComponents {
  readonly verbal: boolean;
  readonly somatic: boolean;
  readonly material: string | null;
}

export interface Spell {
  readonly id: string;
  readonly name: string;
  readonly level: SpellLevel;
  readonly school: SpellSchool;
  readonly classes: readonly string[];
  readonly castingTime: string;
  readonly range: string;
  readonly components: SpellComponents;
  readonly duration: string;
  readonly concentration: boolean;
  readonly ritual: boolean;
  readonly description: string;
}

export type ArmorCategory = 'light' | 'medium' | 'heavy' | 'shield';
export type WeaponCategory = 'simple' | 'martial';

export type WeaponMastery =
  | 'cleave'
  | 'graze'
  | 'nick'
  | 'push'
  | 'sap'
  | 'slow'
  | 'topple'
  | 'vex';

/** Weight is in kilograms, as in the Spanish SRD. */
export interface Item {
  readonly id: string;
  readonly name: string;
  readonly categories: readonly string[];
  readonly cost: Money | null;
  readonly weight: number | null;
  /** Units sold together for the cost, such as 20 arrows; costs and weights are per bundle. */
  readonly bundleSize: number;
}

/** Distances are in metres. */
export interface WeaponRange {
  readonly normal: number;
  readonly long: number | null;
}

export interface Weapon extends Item {
  readonly category: WeaponCategory;
  readonly ranged: boolean;
  readonly damage: string;
  readonly versatileDamage: string | null;
  readonly damageType: string;
  readonly properties: readonly string[];
  readonly mastery: WeaponMastery | null;
  /** Ranged weapons only; the reach of a melee weapon comes from its properties. */
  readonly range: WeaponRange | null;
  readonly thrownRange: WeaponRange | null;
  /** Item spent by each attack, for weapons with the ammunition property. */
  readonly ammunition: string | null;
}

export interface Armor extends Item {
  readonly category: ArmorCategory;
  /** Shields add to the AC instead; for them this is the bonus. */
  readonly baseAc: number;
  /** Maximum Dexterity bonus applied, or null for no cap. */
  readonly dexCap: number | null;
  readonly strengthRequirement: number | null;
  readonly stealthDisadvantage: boolean;
}

export interface ClassFeature {
  readonly id: string;
  readonly name: string;
  readonly level: number;
  readonly description: string;
}

export interface Subclass {
  readonly id: string;
  readonly name: string;
  readonly features: readonly ClassFeature[];
}

export interface Spellcasting {
  readonly ability: AbilityId;
  /** Indexed by class level - 1. */
  readonly cantripsKnown: readonly number[];
  /** Indexed by class level - 1. */
  readonly spellsPrepared: readonly number[];
  /** Indexed by [class level - 1][spell level - 1]. */
  readonly spellSlots: readonly (readonly number[])[];
}

export interface SkillChoices {
  readonly count: number;
  readonly options: readonly string[];
}

export type HitDie = 6 | 8 | 10 | 12;

export interface WeaponProficiencies {
  readonly categories: readonly WeaponCategory[];
  readonly weaponIds: readonly string[];
}

export interface CharacterClass {
  readonly id: string;
  readonly name: string;
  readonly hitDie: HitDie;
  readonly primaryAbilities: readonly AbilityId[];
  readonly savingThrows: readonly [AbilityId, AbilityId];
  readonly skillChoices: SkillChoices;
  readonly armorProficiencies: readonly ArmorCategory[];
  readonly weaponProficiencies: WeaponProficiencies;
  readonly startingEquipment: readonly EquipmentPackage[];
  /** Abilities added to AC when no armor is worn (Barbarian, Monk). */
  readonly unarmoredDefense: readonly AbilityId[];
  readonly spellcasting: Spellcasting | null;
  /** Weapons whose mastery property can be used, indexed by class level - 1. */
  readonly weaponMasteryByLevel: readonly number[];
  readonly subclassLevel: number;
  readonly abilityScoreImprovementLevels: readonly number[];
  readonly features: readonly ClassFeature[];
  readonly subclasses: readonly Subclass[];
}

export interface ProfileCollections {
  readonly abilities: readonly Ability[];
  readonly skills: readonly Skill[];
  readonly languages: readonly Language[];
  readonly species: readonly Species[];
  readonly backgrounds: readonly Background[];
  readonly classes: readonly CharacterClass[];
  readonly feats: readonly Feat[];
  readonly spells: readonly Spell[];
  readonly weapons: readonly Weapon[];
  readonly armors: readonly Armor[];
  readonly items: readonly Item[];
  readonly itemCategories: readonly ItemCategory[];
  readonly weaponProperties: readonly RuleTerm[];
  readonly weaponMasteries: readonly RuleTerm[];
  readonly currencies: readonly Currency[];
}

export interface ProfileScalars {
  readonly id: string;
  readonly name: string;
  readonly baseCurrencyId: string;
  readonly maxLevel: number;
  /** Total XP needed to reach each level, indexed by level - 1. */
  readonly xpByLevel: readonly number[];
  /** Proficiency bonus, indexed by level - 1. */
  readonly proficiencyBonusByLevel: readonly number[];
}

export type RuleProfile = ProfileScalars & ProfileCollections;

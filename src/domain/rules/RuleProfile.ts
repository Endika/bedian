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
  readonly valueInBase: number;
}

export interface Trait {
  readonly id: string;
  readonly name: string;
  readonly description: string;
}

export type Size = 'small' | 'medium';

export interface Species {
  readonly id: string;
  readonly name: string;
  readonly sizes: readonly Size[];
  readonly speed: number;
  readonly traits: readonly Trait[];
}

export interface ItemStack {
  readonly itemId: string;
  readonly quantity: number;
}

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
  readonly skillProficiencies: readonly [string, string];
  readonly toolProficiency: string;
  readonly equipment: readonly EquipmentPackage[];
}

export type FeatCategory = 'origin' | 'general' | 'fighting-style';

export interface Feat {
  readonly id: string;
  readonly name: string;
  readonly category: FeatCategory;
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

export interface Item {
  readonly id: string;
  readonly name: string;
  readonly cost: Money | null;
  readonly weight: number | null;
}

export interface Weapon extends Item {
  readonly category: WeaponCategory;
  readonly ranged: boolean;
  readonly damage: string;
  readonly damageType: string;
  readonly properties: readonly string[];
  readonly mastery: WeaponMastery | null;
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
  readonly species: readonly Species[];
  readonly backgrounds: readonly Background[];
  readonly classes: readonly CharacterClass[];
  readonly feats: readonly Feat[];
  readonly spells: readonly Spell[];
  readonly weapons: readonly Weapon[];
  readonly armors: readonly Armor[];
  readonly items: readonly Item[];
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

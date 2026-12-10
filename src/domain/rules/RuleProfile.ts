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
  readonly sizes: readonly Size[];
  readonly speed: number;
  readonly traits: readonly Trait[];
  /** Spells every character of the species has, whatever its lineage. */
  readonly spells: readonly GrantedSpell[];
  readonly choices: readonly SpeciesChoice[];
}

/** A specific item, or any one item of a category (a gaming set, a holy symbol). */
export type ItemReference = { readonly itemId: string } | { readonly categoryId: string };

/** The tool the character picked for its tool proficiency, such as the one the monk starts with. */
export interface ChosenToolReference {
  readonly chosenTool: true;
}

export type ItemStack = (ItemReference | ChosenToolReference) & {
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

export type FeatCategory = 'origin' | 'general' | 'fighting-style' | 'epic-boon';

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

export interface SpellSchoolInfo {
  readonly id: SpellSchool;
  readonly name: string;
}

export type SpellLevel = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export interface SpellComponents {
  readonly verbal: boolean;
  readonly somatic: boolean;
  readonly material: string | null;
}

/** Times, ranges and durations are text in Spanish, with distances in metres. */
export interface Spell {
  readonly id: string;
  readonly name: string;
  readonly level: SpellLevel;
  readonly school: SpellSchool;
  readonly classes: readonly string[];
  /** Without the ritual option, which is the `ritual` flag. */
  readonly castingTime: string;
  readonly range: string;
  readonly components: SpellComponents;
  readonly duration: string;
  readonly concentration: boolean;
  readonly ritual: boolean;
  readonly description: string;
  /** The cantrip upgrade or the effect of a higher-level slot; null when the spell has none. */
  readonly higherLevel: string | null;
}

export type MagicItemCategoryId =
  | 'armor'
  | 'weapon'
  | 'potion'
  | 'ring'
  | 'rod'
  | 'scroll'
  | 'staff'
  | 'wand'
  | 'wondrous-item';

export interface MagicItemCategory {
  readonly id: MagicItemCategoryId;
  readonly name: string;
}

/** `varies` is an item that comes in several rarities, with `variants` or a table in its text. */
export type MagicItemRarity =
  | 'common'
  | 'uncommon'
  | 'rare'
  | 'very-rare'
  | 'legendary'
  | 'artifact'
  | 'varies';

export interface MagicItemRarityInfo {
  readonly id: MagicItemRarity;
  readonly name: string;
}

/** One of the versions an item comes in, such as the +1 armor, with a rarity of its own. */
export interface MagicItemVariant {
  readonly id: string;
  readonly name: string;
  readonly rarity: Exclude<MagicItemRarity, 'varies'>;
}

/** The weapons or armor an item can be, as items of the profile or as a text such as "any sword". */
export interface MagicItemBase {
  /** Empty when the item can be a whole category, which `description` then says. */
  readonly itemIds: readonly string[];
  readonly description: string | null;
}

/** Attunement the item needs, and who may attune to it (such as "un mago"), if not anyone. */
export interface Attunement {
  readonly restriction: string | null;
}

export interface MagicItem {
  readonly id: string;
  readonly name: string;
  readonly category: MagicItemCategoryId;
  readonly rarity: MagicItemRarity;
  readonly variants: readonly MagicItemVariant[];
  readonly attunement: Attunement | null;
  /** Only the armor and weapons, as the SRD gives it. */
  readonly base: MagicItemBase | null;
  /** The whole text, one paragraph or table row per line. */
  readonly description: string;
}

export type PoisonTypeId = 'contact' | 'ingested' | 'inhaled' | 'injury';

export interface PoisonType {
  readonly id: PoisonTypeId;
  readonly name: string;
}

/** The price is for a single dose. */
export interface Poison {
  readonly id: string;
  readonly name: string;
  readonly type: PoisonTypeId;
  readonly cost: Money;
  readonly description: string;
}

/** A type of damage, such as fire or slashing, with what the SRD gives as its examples. */
export interface DamageType {
  readonly id: string;
  readonly name: string;
  readonly examples: string;
}

/** A condition a creature can have, such as grappled or poisoned, with what it does to the creature. */
export interface Condition {
  readonly id: string;
  readonly name: string;
  readonly description: string;
}

/**
 * An entry of the rules glossary. The tag is the id of the entry that names its family of rules
 * (action, condition, hazard...), and `seeAlso` the ids of the entries its text points to.
 */
export interface RuleEntry {
  readonly id: string;
  readonly name: string;
  readonly tag: string | null;
  readonly seeAlso: readonly string[];
  readonly description: string;
}

/** A part of a core rules chapter, such as "Advantage and Disadvantage", inside the part it belongs to. */
export interface RuleSection {
  readonly id: string;
  readonly name: string;
  readonly parentId: string | null;
  /** Whether it is a box set apart in the chapter rather than one of its headings. */
  readonly sidebar: boolean;
  readonly description: string;
}

export interface CreatureType {
  readonly id: string;
  readonly name: string;
}

export interface CreatureSize {
  readonly id: string;
  readonly name: string;
}

/** A way of moving: walk, burrow, swim, climb or fly. */
export interface SpeedMode {
  readonly id: string;
  readonly name: string;
}

/** A special sense: blindsight, darkvision, tremorsense or truesight. */
export interface Sense {
  readonly id: string;
  readonly name: string;
}

/** A damage resistance, vulnerability or immunity: a type of damage, or a note the SRD gives instead. */
export type MonsterDamageModifier = { readonly damageTypeId: string } | { readonly note: string };

export interface MonsterConditionImmunity {
  readonly conditionId: string;
  /** What limits the immunity, such as an exception; null when there is none. */
  readonly note: string | null;
}

/** Distances are in metres. */
export interface MonsterSpeed {
  readonly modeId: string;
  readonly metres: number;
  /** A flying speed that lets the creature hover. */
  readonly hover: boolean;
  /** When the speed is only had in some form, in Spanish; null otherwise. */
  readonly note: string | null;
}

export interface MonsterSense {
  readonly senseId: string;
  readonly metres: number;
}

/** The modifier and the saving throw bonus, as the stat block prints them. */
export interface MonsterAbility {
  readonly abilityId: AbilityId;
  readonly score: number;
  readonly modifier: number;
  readonly save: number;
}

export interface MonsterSkill {
  readonly skillId: string;
  readonly bonus: number;
}

export interface MonsterLanguages {
  /** The languages of the profile that the text names, in order. */
  readonly languageIds: readonly string[];
  /** The line of the stat block, with telepathy and the limits on speech. */
  readonly description: string;
}

/** `rating` is the challenge rating as a number: 1/8 is 0.125. */
export interface MonsterChallenge {
  readonly rating: number;
  readonly xp: number;
  readonly xpInLair: number | null;
}

/** A trait, action, bonus action, reaction or legendary action, with its text. */
export interface MonsterEntry {
  readonly name: string;
  /** One paragraph or list line per line. */
  readonly description: string;
}

export interface MonsterLegendaryActions {
  /** The uses and the rules that open the section. */
  readonly description: string;
  readonly actions: readonly MonsterEntry[];
}

export interface Monster {
  readonly id: string;
  readonly name: string;
  /** One size, or two when the monster is one or the other. */
  readonly sizes: readonly string[];
  readonly type: string;
  /** Set for a swarm: the size of the creatures it is made of. */
  readonly swarmSize: string | null;
  /** The descriptive tags after the type, in Spanish. */
  readonly tags: readonly string[];
  /** In Spanish, as the SRD writes it: "legal malvado", "sin alineamiento". */
  readonly alignment: string;
  readonly armorClass: number;
  readonly initiative: { readonly modifier: number; readonly score: number };
  readonly hitPoints: { readonly average: number; readonly formula: string };
  readonly speeds: readonly MonsterSpeed[];
  /** The six abilities, in the order of the profile. */
  readonly abilities: readonly MonsterAbility[];
  readonly skills: readonly MonsterSkill[];
  readonly damageVulnerabilities: readonly MonsterDamageModifier[];
  readonly damageResistances: readonly MonsterDamageModifier[];
  readonly damageImmunities: readonly MonsterDamageModifier[];
  readonly conditionImmunities: readonly MonsterConditionImmunity[];
  readonly gear: readonly string[];
  readonly senses: readonly MonsterSense[];
  /** A remark on the senses in Spanish; null when there is none. */
  readonly sensesNote: string | null;
  readonly passivePerception: number;
  readonly languages: MonsterLanguages;
  readonly challenge: MonsterChallenge;
  readonly proficiencyBonus: number;
  readonly traits: readonly MonsterEntry[];
  readonly actions: readonly MonsterEntry[];
  readonly bonusActions: readonly MonsterEntry[];
  readonly reactions: readonly MonsterEntry[];
  readonly legendaryActions: MonsterLegendaryActions | null;
}

/** What a list of monsters shows without opening their stat blocks. */
export interface MonsterIndexEntry {
  readonly id: string;
  readonly name: string;
  readonly challengeRating: number;
  readonly type: string;
  readonly sizes: readonly string[];
  readonly swarmSize: string | null;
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

/** Where a skill choice draws from: the class list, any skill, or skills the character already has. */
export interface SkillPool {
  readonly source: 'class-skills' | 'any' | 'proficient';
  /** Narrows the pool to these skills; null leaves it as the source says. */
  readonly skillIds: readonly string[] | null;
}

/** Proficiencies an option gives when it is picked. */
export interface OptionGrants {
  readonly weaponCategories: readonly WeaponCategory[];
  readonly armorCategories: readonly ArmorCategory[];
}

/** What a character needs before it can pick an option. */
export interface OptionPrerequisite {
  readonly level?: number;
  /** Another option of the same choice that must be picked first. */
  readonly optionId?: string;
}

/** An option of a feature choice, such as a Metamagic option or an Eldritch Invocation. */
export interface FeatureOption extends Trait {
  readonly grants?: OptionGrants;
  readonly prerequisite?: OptionPrerequisite;
}

/** A pick a character makes when it gains a feature. Ids are unique within their feature. */
export type FeatureChoice =
  | {
      readonly kind: 'skill';
      readonly id: string;
      readonly count: number;
      readonly pool: SkillPool;
    }
  | { readonly kind: 'language'; readonly id: string; readonly count: number }
  | {
      readonly kind: 'feat';
      readonly id: string;
      readonly category: FeatCategory;
      /** What may be taken instead of a feat of the category, such as Druidic Warrior. */
      readonly alternatives: readonly Trait[];
      /** Whether a feat of another category is allowed too, as long as the prerequisites are met. */
      readonly anyFeat: boolean;
    }
  | {
      readonly kind: 'options';
      readonly id: string;
      /** Picks made when the feature is gained. */
      readonly count: number;
      /** Class progression holding the total picks by level, when it grows with the class. */
      readonly countProgressionId: string | null;
      readonly options: readonly FeatureOption[];
    };

/** A class or subclass feature, with its Spanish text. */
export interface ClassFeature {
  readonly id: string;
  readonly name: string;
  /** The first class level that gives the feature. */
  readonly level: number;
  /** Every class level that gives it; features that recur, such as Expertise, list each one. */
  readonly levels: readonly number[];
  readonly description: string;
  readonly choices: readonly FeatureChoice[];
}

/** Spells a subclass always has prepared from a class level on. */
export interface AlwaysPreparedSpells {
  readonly level: number;
  /** The option of a subclass feature choice these spells belong to, such as a terrain. */
  readonly optionId?: string;
  readonly spellIds: readonly string[];
}

/** A name in the three grammatical forms the interface picks from, by the gender of the character. */
export interface GenderedName {
  readonly masculine: string;
  readonly feminine: string;
  readonly neutral: string;
}

export interface Subclass {
  readonly id: string;
  readonly name: GenderedName;
  readonly features: readonly ClassFeature[];
  readonly alwaysPreparedSpells: readonly AlwaysPreparedSpells[];
}

export interface Spellcasting {
  readonly ability: AbilityId;
  /** Indexed by class level - 1. */
  readonly cantripsKnown: readonly number[];
  /** Indexed by class level - 1. */
  readonly spellsPrepared: readonly number[];
  /** Indexed by [class level - 1][spell level - 1]; nine entries per level. */
  readonly spellSlots: readonly (readonly number[])[];
  /** Slots come back after a short rest too (Pact Magic). */
  readonly recoversOnShortRest: boolean;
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

export interface ToolChoice {
  readonly count: number;
  readonly from: readonly ItemReference[];
}

export interface ToolProficiencies {
  readonly granted: readonly ItemReference[];
  readonly choices: readonly ToolChoice[];
}

/**
 * What a table value counts: `count` of uses or points, `die` the faces of a die, `d6` a number
 * of d6, `bonus` a flat bonus and `metres` a distance.
 */
export type ProgressionUnit = 'count' | 'die' | 'd6' | 'bonus' | 'metres';

/** A column of the class features table, indexed by class level - 1. */
export interface ProgressionColumn {
  readonly id: string;
  readonly name: string;
  readonly unit: ProgressionUnit;
  readonly values: readonly number[];
}

export interface CharacterClass {
  readonly id: string;
  readonly name: GenderedName;
  readonly hitDie: HitDie;
  readonly primaryAbilities: readonly AbilityId[];
  readonly savingThrows: readonly [AbilityId, AbilityId];
  readonly skillChoices: SkillChoices;
  readonly armorProficiencies: readonly ArmorCategory[];
  readonly weaponProficiencies: WeaponProficiencies;
  readonly toolProficiencies: ToolProficiencies;
  readonly startingEquipment: readonly EquipmentPackage[];
  /** Abilities added to AC when no armor is worn (Barbarian, Monk). */
  readonly unarmoredDefense: readonly AbilityId[];
  readonly spellcasting: Spellcasting | null;
  /** Weapons whose mastery property can be used, indexed by class level - 1. */
  readonly weaponMasteryByLevel: readonly number[];
  readonly subclassLevel: number;
  readonly abilityScoreImprovementLevels: readonly number[];
  /** Resource and damage columns of the class table, such as Rage or Sneak Attack. */
  readonly progression: readonly ProgressionColumn[];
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
  readonly spellSchools: readonly SpellSchoolInfo[];
  readonly magicItems: readonly MagicItem[];
  readonly magicItemCategories: readonly MagicItemCategory[];
  readonly magicItemRarities: readonly MagicItemRarityInfo[];
  readonly poisons: readonly Poison[];
  readonly poisonTypes: readonly PoisonType[];
  readonly damageTypes: readonly DamageType[];
  readonly conditions: readonly Condition[];
  readonly ruleEntries: readonly RuleEntry[];
  readonly ruleSections: readonly RuleSection[];
  readonly creatureTypes: readonly CreatureType[];
  readonly creatureSizes: readonly CreatureSize[];
  readonly speedModes: readonly SpeedMode[];
  readonly senses: readonly Sense[];
  readonly monsters: readonly Monster[];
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

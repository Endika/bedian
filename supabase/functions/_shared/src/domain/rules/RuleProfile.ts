// Generated from src/domain/rules/RuleProfile.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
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
  /** The name in the three grammatical forms; invariable names repeat themselves. */
  readonly forms: GenderedName;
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
  readonly forms: GenderedName;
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

/** The ability increase a feat gives, as the sets of values it allows spread over the abilities it names. */
export interface FeatAbilityIncrease {
  readonly abilityIds: readonly AbilityId[];
  /** Each shape lists the increases from the highest, such as [2] or [1, 1] for one score +2 or two scores +1. */
  readonly shapes: readonly (readonly number[])[];
}

/** What a feat asks its taker to pick, as the data says it. */
export type FeatChoiceSpec =
  | {
      readonly kind: 'spells';
      /** The classes whose list the cantrips and the spell come from; one list serves all of them. */
      readonly listClassIds: readonly string[];
      /** The abilities the spells are cast with. */
      readonly abilityIds: readonly AbilityId[];
      readonly cantrips: number;
      readonly spells: number;
      readonly spellLevel: number;
      /** How many of its spells may be replaced by others of the same list at each level gained. */
      readonly replacements: number;
    }
  | {
      readonly kind: 'proficiencies';
      /** How many proficiencies in all, skills and tools together. */
      readonly count: number;
      readonly skills: boolean;
      /** The category of the tools that may be picked; null when no tool may. */
      readonly toolCategoryId: string | null;
    };

export interface Feat {
  readonly id: string;
  readonly name: string;
  readonly category: FeatCategory;
  readonly prerequisite: FeatPrerequisite | null;
  readonly repeatable: boolean;
  /** Null for a feat that raises no ability score. */
  readonly abilityIncrease: FeatAbilityIncrease | null;
  /** Null for a feat with nothing to pick. */
  readonly choices: FeatChoiceSpec | null;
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

/** An amount of damage: `dice` is a roll such as "2d6+3", or a fixed amount such as "5". */
export interface MonsterDamage {
  readonly dice: string;
  readonly damageTypeId: string;
}

/**
 * The attack roll of an action, read from its text: distances in metres, and the damage that
 * always comes with a hit (not the extra amounts that depend on a condition).
 */
export interface MonsterAttack {
  readonly range: 'melee' | 'ranged' | 'both';
  readonly bonus: number;
  /** Set when the attack reaches in melee. */
  readonly reachMetres: number | null;
  /** Set when the attack is at range: the normal distance and, if there is one, the long one. */
  readonly normalMetres: number | null;
  readonly longMetres: number | null;
  /** Empty when a hit does no damage of its own. */
  readonly damage: readonly MonsterDamage[];
}

/** The saving throw an entry asks for, read from its text. */
export interface MonsterSave {
  readonly abilityId: AbilityId;
  readonly dc: number;
  /** The damage on a failure; empty when a failure has other effects. */
  readonly damage: readonly MonsterDamage[];
  readonly halfOnSuccess: boolean;
}

/**
 * A trait, action, bonus action, reaction or legendary action, with its text. `attack` and `save`
 * are what the text states when it is an attack roll or a saving throw; the text always stays.
 */
export interface MonsterEntry {
  readonly name: string;
  /** One paragraph or list line per line. */
  readonly description: string;
  readonly attack: MonsterAttack | null;
  readonly save: MonsterSave | null;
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
  /** The attacks of its Multiattack action; 1 when it has none or the text does not count them. */
  readonly attacksPerAction: number;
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

/** What an item holds, counted in pieces: 7 flasks of oil are 7, whatever the bundle they are sold in. */
export interface ItemContent {
  readonly itemId: string;
  readonly quantity: number;
}

/** Weight is in kilograms, as in the Spanish SRD. */
export interface Item {
  readonly id: string;
  readonly name: string;
  readonly categories: readonly string[];
  readonly cost: Money | null;
  readonly weight: number | null;
  /** Units sold together for the cost, such as 20 arrows; costs and weights are per bundle. */
  readonly bundleSize: number;
  /** What a pack holds, the SRD's equipment packs; the others hold nothing. */
  readonly contents?: readonly ItemContent[];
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
  /** The languages it teaches on its own, such as Thieves' Cant; the ones it lets the person pick are in `choices`. */
  readonly languageIds: readonly string[];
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
  /** Whether the class needs all its primary abilities (monk) or any one of them (fighter). */
  readonly primaryAbilityMode: 'all' | 'any';
  readonly savingThrows: readonly [AbilityId, AbilityId];
  readonly skillChoices: SkillChoices;
  readonly armorProficiencies: readonly ArmorCategory[];
  readonly weaponProficiencies: WeaponProficiencies;
  readonly toolProficiencies: ToolProficiencies;
  readonly startingEquipment: readonly EquipmentPackage[];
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

/** A short form the rules use, such as "CA" for armor class, with what it stands for. */
export interface Abbreviation {
  readonly id: string;
  readonly abbreviation: string;
  readonly meaning: string;
}

/** The way to roll the six scores: the dice thrown, and how many of the highest are added up. */
export interface RandomScoreMethod {
  readonly rolls: number;
  readonly dice: number;
  readonly sides: number;
  readonly keepHighest: number;
  readonly description: string;
}

export interface PointBuyCost {
  readonly score: number;
  readonly cost: number;
}

export interface ClassScoreArray {
  readonly classId: string;
  readonly scores: Readonly<Record<AbilityId, number>>;
}

export interface AbilityScoreGeneration {
  readonly standardArray: readonly number[];
  readonly random: RandomScoreMethod;
  readonly pointBuy: {
    readonly budget: number;
    readonly costs: readonly PointBuyCost[];
  };
  /** How to assign the standard array to each class. */
  readonly standardArrayByClass: readonly ClassScoreArray[];
}

export interface LanguageRoll {
  readonly minRoll: number;
  readonly maxRoll: number;
  readonly languageId: string;
}

export interface LanguageTables {
  readonly standard: {
    readonly sides: number;
    /** The language every player character knows, which is not rolled. */
    readonly knownByAllId: string;
    /** The standard languages a character picks besides the one everyone knows. */
    readonly chosenCount: number;
    readonly rows: readonly LanguageRoll[];
  };
}

export interface LevelAdvancementStep {
  readonly id: string;
  readonly name: string;
  readonly description: string;
}

export interface LevelAdvancement {
  /** The hit points a character has at level 1 before the Constitution modifier, by class id. */
  readonly levelOneHitPoints: Readonly<Record<string, number>>;
  /** The fixed hit points gained per level above the first before the Constitution modifier, by class id. */
  readonly fixedHitPoints: Readonly<Record<string, number>>;
  readonly steps: readonly LevelAdvancementStep[];
  /** The spells a class keeps in a spellbook, by class id: those it starts with and those it adds per level after the first. */
  readonly spellbooks: Readonly<Record<string, SpellbookSize>>;
  /** What a character may replace when it gains a level in each class, by class id. */
  readonly replacements: Readonly<Record<string, ReplacementRule>>;
  /** The classes whose weapon masteries are for melee weapons only. */
  readonly meleeMasteryClassIds: readonly string[];
}

/**
 * How many of what a character has it may replace when it gains a level in the class; null leaves
 * it free, as it is for what the class changes when it rests.
 */
export interface ReplacementRule {
  readonly cantrips: number | null;
  readonly prepared: number | null;
  /** The cantrips an option gives from the list of another class, for each option. */
  readonly bonusCantrips: number | null;
  /** The fighting style feats it may replace by another one. */
  readonly fightingStyles: number;
  /** The options picked in a feature, by feature id; a feature not here is free. */
  readonly choices: Readonly<Record<string, number>>;
}

export interface SpellbookSize {
  readonly initial: number;
  readonly perLevel: number;
}

export interface RarityCount {
  readonly rarityId: string;
  readonly count: number;
}

export interface StartingGold {
  readonly currencyId: string;
  readonly base: number;
  readonly dice: { readonly count: number; readonly sides: number; readonly multiplier: number };
}

/** What a character starting at a level in the band has besides the standard equipment. */
export interface StartingBand {
  readonly minLevel: number;
  readonly maxLevel: number;
  readonly gold: StartingGold | null;
  readonly magicItems: readonly RarityCount[];
}

export interface MulticlassPrerequisite {
  /** Whether the character needs the minimum score in all the abilities or in any one of them. */
  readonly match: 'all' | 'any';
  readonly abilityIds: readonly AbilityId[];
}

export interface MulticlassProficiencies {
  readonly weaponCategories: readonly WeaponCategory[];
  readonly armorCategories: readonly ArmorCategory[];
  /** The skills to choose: from every skill or from the skills of the class. */
  readonly skills: { readonly count: number; readonly pool: 'any' | 'class' } | null;
  readonly toolIds: readonly string[];
  readonly toolChoices: { readonly count: number; readonly categoryId: string } | null;
}

export interface MulticlassClass {
  readonly classId: string;
  readonly prerequisite: MulticlassPrerequisite;
  /** How the levels of the class count towards the spellcaster level; half the levels round up. */
  readonly casterShare: 'full' | 'half' | null;
  readonly proficiencies: MulticlassProficiencies;
}

export interface Multiclassing {
  /** The score a character needs in the primary abilities of the new class and the current ones. */
  readonly minimumScore: number;
  readonly classes: readonly MulticlassClass[];
  /** Spell slots by spellcaster level - 1 and then by spell level - 1; 0 where there are none. */
  readonly casterSpellSlots: readonly (readonly number[])[];
}

export interface TravelPaceEffect {
  readonly mode: 'advantage' | 'disadvantage';
  readonly skillIds: readonly string[];
}

export interface TravelPace {
  readonly id: string;
  readonly name: string;
  readonly metresPerMinute: number;
  readonly kilometresPerHour: number;
  readonly kilometresPerDay: number;
  readonly effects: readonly TravelPaceEffect[];
}

export interface TravelTerrain {
  readonly id: string;
  readonly name: string;
  /** The fastest pace the terrain allows; null where the vehicle sets it. */
  readonly maxPaceId: string | null;
  /** The distance of an encounter in metres: `count` dice of `sides` sides times `metresPerDie`. */
  readonly encounterDistance: {
    readonly count: number;
    readonly sides: number;
    readonly metresPerDie: number;
  };
  readonly foragingDc: number;
  readonly navigationDc: number;
  readonly searchDc: number;
  readonly note: string | null;
}

export interface Travel {
  readonly paces: readonly TravelPace[];
  readonly terrains: readonly TravelTerrain[];
}

/** The XP an encounter may be worth for each character of the party. */
export interface EncounterXpBudget {
  readonly low: number;
  readonly moderate: number;
  readonly high: number;
}

/** One of the alignments a character may have. */
export interface Alignment {
  readonly id: string;
  readonly name: string;
}

export interface Trinket {
  readonly id: string;
  /** The result of the 1d100 roll that gives it; 100 stands for 00. */
  readonly roll: number;
  readonly description: string;
}

export interface TrapSeverity {
  readonly severity: 'moderate' | 'deadly';
  readonly minLevel: number;
  readonly maxLevel: number;
}

export interface TrapLevelTable {
  readonly columns: readonly string[];
  readonly rows: readonly (readonly string[])[];
}

export interface Trap {
  readonly id: string;
  readonly name: string;
  readonly severities: readonly TrapSeverity[];
  readonly trigger: string;
  readonly duration: string;
  readonly description: string;
  readonly countermeasures: string;
  /** How to adapt the trap to higher levels; null where the trap has no rule for it. */
  readonly scaling: string | null;
  readonly levelTable: TrapLevelTable | null;
}

/** What an effect needs besides its source: a class level it only works from. */
interface EffectCondition {
  /** The level in the class of the source (the character level for a source that is not a class feature). */
  readonly minClassLevel?: number;
}

/**
 * A number a feature, trait, lineage or feat changes on the sheet. The mechanics of the profile
 * decide what each kind does; the data says which sources have it.
 */
export type Effect = EffectCondition &
  (
    | {
        readonly kind: 'max-hp';
        readonly perLevel: number;
        /** Per level of the class of the source, or per character level. */
        readonly scope: 'character' | 'class';
      }
    | {
        readonly kind: 'speed';
        /** Metres added unless wearing heavy armor, or any armor or shield. */
        readonly addMetres: number;
        readonly unless: 'heavy-armor' | 'armor';
      }
    | {
        /** Metres the class table column adds at the class level, unless wearing heavy armor, or any armor or shield. */
        readonly kind: 'speed-column';
        readonly progressionId: string;
        readonly unless: 'heavy-armor' | 'armor';
      }
    | { readonly kind: 'base-speed'; readonly metres: number }
    | {
        readonly kind: 'ac-bonus';
        readonly value: number;
        /** `armored` is with body armor worn. */
        readonly when: 'armored' | 'always';
      }
    | {
        /** 10 plus Dexterity plus these abilities, when no armor is worn. */
        readonly kind: 'unarmored-ac';
        readonly abilities: readonly AbilityId[];
        readonly allowsShield: boolean;
      }
    | { readonly kind: 'initiative'; readonly add: 'proficiency' | 'half-proficiency' }
    | { readonly kind: 'half-proficiency-unskilled' }
    /** The attacks of the Attack action; a character with several of these has the most. */
    | { readonly kind: 'extra-attack'; readonly attacks: number }
    | {
        /** Cantrips known on top of those of the class table. */
        readonly kind: 'extra-cantrips';
        readonly count: number;
        /** The class whose list the cantrips come from; null for the list of the class that has the effect. */
        readonly listClassId: string | null;
      }
    | {
        readonly kind: 'ability-increase';
        readonly abilities: readonly AbilityId[];
        readonly value: number;
        readonly max: number;
      }
    | { readonly kind: 'save-proficiency'; readonly abilities: readonly AbilityId[] | 'all' }
    | {
        /** A bonus equal to the modifier of the ability, at least `minimum`, to every saving throw. */
        readonly kind: 'save-bonus';
        readonly ability: AbilityId;
        readonly minimum: number;
      }
    | {
        /** A bonus equal to the modifier of the ability, at least `minimum`, to the checks of these skills. */
        readonly kind: 'skill-bonus';
        readonly skillIds: readonly string[];
        readonly ability: AbilityId;
        readonly minimum: number;
      }
  );

/** The effects of a source, by its id: a class or subclass feature, an option of one, a species trait, a lineage option or a feat. */
export interface SourceEffects {
  readonly id: string;
  readonly effects: readonly Effect[];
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
  readonly abbreviations: readonly Abbreviation[];
  readonly trinkets: readonly Trinket[];
  /** The alignments of a character, in the order of the grid: lawful, neutral and chaotic for each of good, neutral and evil. */
  readonly alignments: readonly Alignment[];
  readonly traps: readonly Trap[];
  readonly effects: readonly SourceEffects[];
}

export interface ProfileScalars {
  readonly id: string;
  readonly name: string;
  /** The set of game mechanics the profile plays by, which the mechanics registry resolves. */
  readonly mechanicsId: string;
  readonly baseCurrencyId: string;
  readonly maxLevel: number;
  /** Total XP needed to reach each level, indexed by level - 1. */
  readonly xpByLevel: readonly number[];
  /** Proficiency bonus, indexed by level - 1. */
  readonly proficiencyBonusByLevel: readonly number[];
  readonly abilityScoreGeneration: AbilityScoreGeneration;
  readonly languageTables: LanguageTables;
  readonly levelAdvancement: LevelAdvancement;
  /** In the order of the levels, which together cover the levels from 2 to the maximum. */
  readonly startingAtHigherLevels: readonly StartingBand[];
  readonly multiclassing: Multiclassing;
  readonly travel: Travel;
  /** By level - 1. */
  readonly encounterXpBudget: readonly EncounterXpBudget[];
}

export type RuleProfile = ProfileScalars & ProfileCollections;

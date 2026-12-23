import type {
  Abbreviation,
  Ability,
  Alignment,
  Condition,
  Currency,
  DamageType,
  Language,
  RuleEntry,
  RuleSection,
  RuleTerm,
  Skill,
  Trinket,
} from './profile/basics';
import type { CharacterClass } from './profile/classes';
import type {
  AbilityScoreGeneration,
  LanguageTables,
  LevelAdvancement,
  Multiclassing,
  StartingBand,
} from './profile/creation';
import type { SourceEffects } from './profile/effects';
import type { Armor, Item, ItemCategory, Poison, PoisonType, Weapon } from './profile/equipment';
import type { Feat } from './profile/feats';
import type {
  MagicItem,
  MagicItemCategory,
  MagicItemRarityInfo,
  Spell,
  SpellSchoolInfo,
} from './profile/magic';
import type { CreatureSize, CreatureType, Monster, Sense, SpeedMode } from './profile/monsters';
import type { Background, Species } from './profile/origins';
import type { EncounterXpBudget, Trap, Travel } from './profile/world';

export type * from './profile/basics';
export type * from './profile/classes';
export type * from './profile/creation';
export type * from './profile/effects';
export type * from './profile/equipment';
export type * from './profile/feats';
export type * from './profile/magic';
export type * from './profile/monsters';
export type * from './profile/origins';
export type * from './profile/world';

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

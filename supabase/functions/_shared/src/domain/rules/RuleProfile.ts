// Generated from src/domain/rules/RuleProfile.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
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
} from './profile/basics.ts';
import type { CharacterClass } from './profile/classes.ts';
import type {
  AbilityScoreGeneration,
  LanguageTables,
  LevelAdvancement,
  Multiclassing,
  StartingBand,
} from './profile/creation.ts';
import type { SourceEffects } from './profile/effects.ts';
import type { Armor, Item, ItemCategory, Poison, PoisonType, Weapon } from './profile/equipment.ts';
import type { Feat } from './profile/feats.ts';
import type {
  MagicItem,
  MagicItemCategory,
  MagicItemRarityInfo,
  Spell,
  SpellSchoolInfo,
} from './profile/magic.ts';
import type { CreatureSize, CreatureType, Monster, Sense, SpeedMode } from './profile/monsters.ts';
import type { Background, Species } from './profile/origins.ts';
import type { EncounterXpBudget, Trap, Travel } from './profile/world.ts';

export type * from './profile/basics.ts';
export type * from './profile/classes.ts';
export type * from './profile/creation.ts';
export type * from './profile/effects.ts';
export type * from './profile/equipment.ts';
export type * from './profile/feats.ts';
export type * from './profile/magic.ts';
export type * from './profile/monsters.ts';
export type * from './profile/origins.ts';
export type * from './profile/world.ts';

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

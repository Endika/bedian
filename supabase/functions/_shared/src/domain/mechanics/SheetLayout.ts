// Generated from src/domain/mechanics/SheetLayout.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character } from '../character/Character.ts';
import type { DerivedStats } from '../character/DerivedStats.ts';
import type {
  AbilityId,
  ArmorCategory,
  GenderedName,
  RuleProfile,
  Trait,
  WeaponCategory,
} from '../rules/RuleProfile.ts';

export type SheetBlockId =
  | 'abilities'
  | 'saves'
  | 'skills'
  | 'combat'
  | 'features'
  | 'proficiencies'
  | 'equipment'
  | 'spells'
  | 'personality';

/** A name that is either one of the profile, in the forms the gender of the character picks from, or plain text. */
export type SheetTitle = GenderedName | string;

/** The traits of the character that come from one place: a class, a subclass, the species, the background or its feats. */
export interface SheetFeatureGroup {
  readonly id: string;
  readonly title: SheetTitle;
  readonly features: readonly Trait[];
}

/** One source of spells, with the ability it casts with when it has one. */
export interface SheetSpellSource {
  readonly id: string;
  readonly title: SheetTitle;
  readonly casting: {
    readonly abilityId: AbilityId;
    readonly saveDc: number;
    readonly attackBonus: number;
  } | null;
  readonly cantripIds: readonly string[];
  readonly preparedIds: readonly string[];
  readonly spellbookIds: readonly string[];
  /** Those the character always has ready, as a subclass or the species gives them. */
  readonly grantedIds: readonly string[];
}

/** A spell that a class always has ready and casts without a slot. */
export interface FreeSpell {
  readonly classId: string;
  readonly spellId: string;
  /** How many times between long rests, or null for as many as it wants. */
  readonly uses: number | null;
  /** Whether it is cast only on whoever casts it. */
  readonly self: boolean;
}

/** A feature that gives back some of the magic spent, once between long rests. */
export interface MagicRecovery {
  readonly id: string;
  readonly name: string;
  readonly gives:
    | { readonly kind: 'slots'; readonly levels: number }
    | { readonly kind: 'pact'; readonly whole: boolean }
    | { readonly kind: 'points'; readonly points: number };
}

/** The points of a sorcerer, what it picked to spend them on, and what a slot of each level costs, from level 1. */
export interface Sorcery {
  readonly points: number;
  readonly options: readonly {
    readonly id: string;
    readonly name: string;
    readonly cost: number;
  }[];
  readonly slotCosts: readonly number[];
}

/** What a profile's rules decide about the lists of a sheet, by id: the interface names and formats them. */
export interface SheetFacts {
  readonly hitDice: readonly { readonly level: number; readonly die: number }[];
  readonly featureGroups: readonly SheetFeatureGroup[];
  readonly training: {
    readonly armorCategories: readonly ArmorCategory[];
    readonly weaponCategories: readonly WeaponCategory[];
    readonly weaponIds: readonly string[];
    readonly toolIds: readonly string[];
    readonly languageIds: readonly string[];
  };
  readonly spellSources: readonly SheetSpellSource[];
  readonly freeSpells: readonly FreeSpell[];
  readonly recoveries: readonly MagicRecovery[];
  readonly sorcery: Sorcery | null;
  /** Whether the armor worn puts the wearer at a disadvantage on Stealth. */
  readonly stealthDisadvantage: boolean;
}

/**
 * Which blocks the sheet of a profile has and in what order. It must be pure and deterministic,
 * never repeat a block, and list a block only when it has something to show.
 */
export interface SheetLayout {
  blocks(stats: DerivedStats): readonly SheetBlockId[];
  /** What the lists of the sheet hold. It must be pure and deterministic, and refuse a character the profile cannot work out with a `CharacterRulesError`. */
  facts(character: Character, profile: RuleProfile, stats: DerivedStats): SheetFacts;
}

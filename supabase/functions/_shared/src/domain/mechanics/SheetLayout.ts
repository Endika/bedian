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

export type SheetTitle = GenderedName | string;

export interface SheetFeatureGroup {
  readonly id: string;
  readonly title: SheetTitle;
  readonly features: readonly Trait[];
}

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
  /** Always ready, given by a subclass or the species. */
  readonly grantedIds: readonly string[];
}

/** Always ready and cast without a slot. */
export interface FreeSpell {
  readonly classId: string;
  readonly spellId: string;
  /** Between long rests; null for unlimited. */
  readonly uses: number | null;
  /** Only on the caster. */
  readonly self: boolean;
}

/** Once between long rests. */
export interface MagicRecovery {
  readonly id: string;
  readonly name: string;
  readonly gives:
    | { readonly kind: 'slots'; readonly levels: number }
    | { readonly kind: 'pact'; readonly whole: boolean }
    | { readonly kind: 'points'; readonly points: number };
}

/** `slotCosts` in points, from level 1. */
export interface Sorcery {
  readonly points: number;
  readonly options: readonly {
    readonly id: string;
    readonly name: string;
    readonly cost: number;
  }[];
  readonly slotCosts: readonly number[];
}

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
  /** With an effect that a feature of the character changes. */
  readonly alteredSpellIds: readonly string[];
  readonly recoveries: readonly MagicRecovery[];
  readonly sorcery: Sorcery | null;
  /** The armor worn gives disadvantage on Stealth. */
  readonly stealthDisadvantage: boolean;
}

/**
 * Must be pure and deterministic, never repeat a block, and list one only when it has something to
 * show.
 */
export interface SheetLayout {
  blocks(stats: DerivedStats): readonly SheetBlockId[];
  /**
   * Must be pure and deterministic, and refuse a character the profile cannot work out with
   * `CharacterRulesError`.
   */
  facts(character: Character, profile: RuleProfile, stats: DerivedStats): SheetFacts;
}

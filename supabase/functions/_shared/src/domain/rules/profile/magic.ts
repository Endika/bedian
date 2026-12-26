// Generated from src/domain/rules/profile/magic.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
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

/** Times, ranges and durations are Spanish text, distances in metres. */
export interface Spell {
  readonly id: string;
  readonly name: string;
  readonly level: SpellLevel;
  readonly school: SpellSchool;
  readonly classes: readonly string[];
  /** Without the ritual option, which is `ritual`. */
  readonly castingTime: string;
  readonly range: string;
  readonly components: SpellComponents;
  readonly duration: string;
  readonly concentration: boolean;
  readonly ritual: boolean;
  readonly description: string;
  /** Cantrip upgrade or higher-slot effect; null for none. */
  readonly higherLevel: string | null;
}

export type MagicItemCategoryId =
  'armor' | 'weapon' | 'potion' | 'ring' | 'rod' | 'scroll' | 'staff' | 'wand' | 'wondrous-item';

export interface MagicItemCategory {
  readonly id: MagicItemCategoryId;
  readonly name: string;
}

/** `varies` has several rarities, in `variants` or a table in its text. */
export type MagicItemRarity =
  'common' | 'uncommon' | 'rare' | 'very-rare' | 'legendary' | 'artifact' | 'varies';

export interface MagicItemRarityInfo {
  readonly id: MagicItemRarity;
  readonly name: string;
}

export interface MagicItemVariant {
  readonly id: string;
  readonly name: string;
  readonly rarity: Exclude<MagicItemRarity, 'varies'>;
}

/** As items of the profile or a text such as "any sword". */
export interface MagicItemBase {
  /** Empty when it can be a whole category, said in `description`. */
  readonly itemIds: readonly string[];
  readonly description: string | null;
}

/** `restriction` says who may attune (e.g. "un mago"); null for anyone. */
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
  /** Only armor and weapons have it. */
  readonly base: MagicItemBase | null;
  /** One paragraph or table row per line. */
  readonly description: string;
}

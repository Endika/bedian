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
  'armor' | 'weapon' | 'potion' | 'ring' | 'rod' | 'scroll' | 'staff' | 'wand' | 'wondrous-item';

export interface MagicItemCategory {
  readonly id: MagicItemCategoryId;
  readonly name: string;
}

/** `varies` is an item that comes in several rarities, with `variants` or a table in its text. */
export type MagicItemRarity =
  'common' | 'uncommon' | 'rare' | 'very-rare' | 'legendary' | 'artifact' | 'varies';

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

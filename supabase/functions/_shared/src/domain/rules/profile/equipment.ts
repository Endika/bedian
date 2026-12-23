// Generated from src/domain/rules/profile/equipment.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Money } from './basics.ts';

export interface ItemCategory {
  readonly id: string;
  readonly name: string;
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

export type ArmorCategory = 'light' | 'medium' | 'heavy' | 'shield';

export type WeaponCategory = 'simple' | 'martial';

export type WeaponMastery =
  'cleave' | 'graze' | 'nick' | 'push' | 'sap' | 'slow' | 'topple' | 'vex';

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

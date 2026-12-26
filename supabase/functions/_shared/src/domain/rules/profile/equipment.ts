// Generated from src/domain/rules/profile/equipment.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Money } from './basics.ts';

export interface ItemCategory {
  readonly id: string;
  readonly name: string;
}

/** A specific item, or any one of a category (a gaming set, a holy symbol). */
export type ItemReference = { readonly itemId: string } | { readonly categoryId: string };

/** The one picked for the tool proficiency, such as the monk's. */
export interface ChosenToolReference {
  readonly chosenTool: true;
}

export type ItemStack = (ItemReference | ChosenToolReference) & {
  readonly quantity: number;
  readonly note?: string;
};

/** One alternative of the starting equipment. */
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

/** Price per dose. */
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

/** Counted in pieces, whatever the bundle they are sold in. */
export interface ItemContent {
  readonly itemId: string;
  readonly quantity: number;
}

/** Weight in kilograms, as in the Spanish SRD. */
export interface Item {
  readonly id: string;
  readonly name: string;
  readonly categories: readonly string[];
  readonly cost: Money | null;
  readonly weight: number | null;
  /** Units sold together, such as 20 arrows; cost and weight are per bundle. */
  readonly bundleSize: number;
  /** Only the SRD's equipment packs have it. */
  readonly contents?: readonly ItemContent[];
}

/** In metres. */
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
  /** Ranged weapons only; melee reach comes from properties. */
  readonly range: WeaponRange | null;
  readonly thrownRange: WeaponRange | null;
  /** For weapons with the ammunition property. */
  readonly ammunition: string | null;
}

export interface Armor extends Item {
  readonly category: ArmorCategory;
  /** For shields, the bonus added to the AC. */
  readonly baseAc: number;
  /** Max Dexterity bonus; null for no cap. */
  readonly dexCap: number | null;
  readonly strengthRequirement: number | null;
  readonly stealthDisadvantage: boolean;
}

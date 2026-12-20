// Generated from src/application/compendium/equipment.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Armor, Item, Poison, Weapon, WeaponRange } from '../../domain/rules/RuleProfile.ts';
import type { EquipmentBook } from './CompendiumRepository.ts';
import { formatMetres, nameOf } from './format.ts';

export type EquipmentDetail =
  | { readonly kind: 'weapon'; readonly item: Weapon }
  | { readonly kind: 'armor'; readonly item: Armor }
  | { readonly kind: 'gear'; readonly item: Item }
  | { readonly kind: 'poison'; readonly item: Poison };

export function findEquipment(book: EquipmentBook, id: string): EquipmentDetail | undefined {
  const weapon = book.weapons.find((candidate) => candidate.id === id);
  if (weapon) return { kind: 'weapon', item: weapon };
  const armor = book.armors.find((candidate) => candidate.id === id);
  if (armor) return { kind: 'armor', item: armor };
  const gear = book.items.find((candidate) => candidate.id === id);
  if (gear) return { kind: 'gear', item: gear };
  const poison = book.poisons.find((candidate) => candidate.id === id);
  return poison ? { kind: 'poison', item: poison } : undefined;
}

export function armorClassText(armor: Armor): string {
  if (armor.category === 'shield') return `+${armor.baseAc}`;
  if (armor.dexCap === 0) return String(armor.baseAc);
  const cap = armor.dexCap === null ? '' : ` (máx. +${armor.dexCap})`;
  return `${armor.baseAc} + mod. de Destreza${cap}`;
}

export function weaponDamageText(
  weapon: Weapon,
  damageTypes: EquipmentBook['damageTypes'],
): string {
  const type = nameOf(damageTypes, weapon.damageType).toLowerCase();
  const versatile =
    weapon.versatileDamage === null ? '' : `, o ${weapon.versatileDamage} a dos manos`;
  return `${weapon.damage} ${type}${versatile}`;
}

export function weaponRangeText(range: WeaponRange): string {
  return range.long === null
    ? formatMetres(range.normal)
    : `${formatMetres(range.normal)} / ${formatMetres(range.long)}`;
}

export interface WeaponTerm {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly mastery: boolean;
}

/** The properties of a weapon and its mastery, with their rules text. */
export function weaponTerms(weapon: Weapon, book: EquipmentBook): WeaponTerm[] {
  const properties = weapon.properties.flatMap((id) => {
    const term = book.properties.find((candidate) => candidate.id === id);
    return term ? [{ ...term, mastery: false }] : [];
  });
  const mastery = book.masteries.find((candidate) => candidate.id === weapon.mastery);
  return mastery ? [...properties, { ...mastery, mastery: true }] : properties;
}

export function equipmentName(book: EquipmentBook, id: string): string {
  return findEquipment(book, id)?.item.name ?? id;
}

export interface PackLine {
  readonly id: string;
  readonly name: string;
  readonly quantity: number;
}

/** What a pack holds, with the names the compendium gives. */
export function packLines(book: EquipmentBook, item: Item): PackLine[] {
  return (item.contents ?? []).map(({ itemId, quantity }) => ({
    id: itemId,
    name: equipmentName(book, itemId),
    quantity,
  }));
}

// Generated from src/application/compendium/classInfo.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type {
  EquipmentPackage,
  ItemReference,
  ItemStack,
  ToolProficiencies,
  WeaponProficiencies,
} from '../../domain/rules/RuleProfile.ts';
import { orList } from '../shared/lists.ts';
import type { EquipmentBook } from './CompendiumRepository.ts';
import { equipmentName } from './equipment.ts';
import { formatMoney, nameOf } from './format.ts';

const NONE = 'Ninguna';

export function weaponProficiencyText(
  proficiencies: WeaponProficiencies,
  book: EquipmentBook,
): string {
  const categories = proficiencies.categories
    .map((category) => (category === 'simple' ? 'sencillas' : 'marciales'))
    .join(' y ');
  const weapons = proficiencies.weaponIds.map((id) => equipmentName(book, id)).join(', ');
  if (categories !== '' && weapons !== '') return `${categories}, además de ${weapons}`;
  return categories + weapons || NONE;
}

export function referenceName(reference: ItemReference, book: EquipmentBook): string {
  return 'itemId' in reference
    ? equipmentName(book, reference.itemId)
    : nameOf(book.categories, reference.categoryId);
}

export function toolProficiencyText(tools: ToolProficiencies, book: EquipmentBook): string {
  const granted = tools.granted.map((reference) => referenceName(reference, book));
  const choices = tools.choices.map(
    (choice) =>
      `elige ${choice.count} entre ${orList(choice.from.map((reference) => referenceName(reference, book)))}`,
  );
  return [...granted, ...choices].join('; ') || NONE;
}

function stackText(stack: ItemStack, book: EquipmentBook): string {
  const name = 'chosenTool' in stack ? 'herramienta elegida' : referenceName(stack, book);
  const note = stack.note === undefined ? '' : ` ${stack.note}`;
  const quantity = stack.quantity > 1 ? ` ×${stack.quantity}` : '';
  return `${name}${note}${quantity}`;
}

export interface PackageText {
  readonly letter: string;
  readonly text: string;
}

/** The alternatives of the starting equipment, lettered A, B... with their items and money. */
export function packageTexts(
  packages: readonly EquipmentPackage[],
  book: EquipmentBook,
): PackageText[] {
  return packages.map((option) => ({
    letter: option.id.toUpperCase(),
    text: [
      ...option.items.map((stack) => stackText(stack, book)),
      option.money === null ? null : formatMoney(option.money, book.currencies),
    ]
      .filter((part) => part !== null)
      .join(', '),
  }));
}

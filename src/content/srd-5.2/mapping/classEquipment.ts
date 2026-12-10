import type { EquipmentPackage, ItemStack } from '../../../domain/rules/RuleProfile.ts';
import { type Glossary, translate } from './glossary.ts';
import { mapPackages, packageId } from './packages.ts';
import type { RawClass } from './raw.ts';

/**
 * Mistakes of the 5e-bits starting equipment against the Spanish SRD, by class and package
 * ("class:package"). Each replaces the item list of that package; the gold stays as the source
 * has it, which matches the SRD in every case.
 * - bard:a lacks the musical instrument of your choice.
 * - druid:a and wizard:a lack that the quarterstaff is the focus the SRD names.
 * - monk:a lists a nested choice; the SRD says the tool chosen for the tool proficiency.
 * - warlock:a lacks the subject of the book, "Occult Lore" in the SRD.
 * The note of a stack is the English key of the glossary.
 */
export const PACKAGE_FIXES: Readonly<Record<string, readonly ItemStack[]>> = {
  'bard:a': [
    { itemId: 'leather-armor', quantity: 1 },
    { itemId: 'dagger', quantity: 2 },
    { categoryId: 'musical-instruments', quantity: 1 },
    { itemId: 'entertainers-pack', quantity: 1 },
  ],
  'druid:a': [
    { itemId: 'leather-armor', quantity: 1 },
    { itemId: 'shield', quantity: 1 },
    { itemId: 'sickle', quantity: 1 },
    { itemId: 'quarterstaff', quantity: 1, note: 'Druidic Focus' },
    { itemId: 'explorers-pack', quantity: 1 },
    { itemId: 'herbalism-kit', quantity: 1 },
  ],
  'monk:a': [
    { itemId: 'spear', quantity: 1 },
    { itemId: 'dagger', quantity: 5 },
    { chosenTool: true, quantity: 1 },
    { itemId: 'explorers-pack', quantity: 1 },
  ],
  'warlock:a': [
    { itemId: 'leather-armor', quantity: 1 },
    { itemId: 'sickle', quantity: 1 },
    { itemId: 'dagger', quantity: 2 },
    { itemId: 'orb', quantity: 1 },
    { itemId: 'book', quantity: 1, note: 'Occult Lore' },
    { itemId: 'scholars-pack', quantity: 1 },
  ],
  'wizard:a': [
    { itemId: 'dagger', quantity: 2 },
    { itemId: 'quarterstaff', quantity: 1, note: 'Arcane Focus' },
    { itemId: 'robe', quantity: 1 },
    { itemId: 'spellbook', quantity: 1 },
    { itemId: 'scholars-pack', quantity: 1 },
  ],
};

const translateNote = (stack: ItemStack, glossary: Glossary): ItemStack =>
  stack.note === undefined
    ? stack
    : { ...stack, note: translate(glossary, 'itemNotes', stack.note).name };

export function mapStartingEquipment(raw: RawClass, glossary: Glossary): EquipmentPackage[] {
  const [equipment, ...others] = raw.starting_equipment_options;
  if (equipment === undefined || others.length > 0) {
    throw new Error(`Class "${raw.index}" must have exactly one starting equipment choice`);
  }
  return mapPackages(equipment.from.options, `Class "${raw.index}"`, glossary, (id) =>
    PACKAGE_FIXES[`${raw.index}:${id}`]?.map((stack) => translateNote(stack, glossary)),
  );
}

/** The fixes whose class or package the data no longer has: the data changed, the fix must go. */
export function assertFixesUsed(classes: readonly RawClass[]): void {
  const packages = new Set(
    classes.flatMap((raw) =>
      (raw.starting_equipment_options[0]?.from.options ?? []).map(
        (_, index) => `${raw.index}:${packageId(index)}`,
      ),
    ),
  );
  for (const key of Object.keys(PACKAGE_FIXES)) {
    if (!packages.has(key)) {
      throw new Error(`The equipment fix "${key}" matches no starting equipment package`);
    }
  }
}

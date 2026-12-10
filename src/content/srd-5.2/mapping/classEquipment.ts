import type { EquipmentPackage, ItemStack } from '../../../domain/rules/RuleProfile.ts';
import type { ClassFixes } from './fixes.ts';
import { type Glossary, translate } from './glossary.ts';
import { mapPackages, packageId } from './packages.ts';
import type { RawClass } from './raw.ts';

const translateNote = (stack: ItemStack, glossary: Glossary): ItemStack =>
  stack.note === undefined
    ? stack
    : { ...stack, note: translate(glossary, 'itemNotes', stack.note).name };

export function mapStartingEquipment(
  raw: RawClass,
  glossary: Glossary,
  fixes: ClassFixes['packages'],
): EquipmentPackage[] {
  const [equipment, ...others] = raw.starting_equipment_options;
  if (equipment === undefined || others.length > 0) {
    throw new Error(`Class "${raw.index}" must have exactly one starting equipment choice`);
  }
  return mapPackages(equipment.from.options, `Class "${raw.index}"`, glossary, (id) =>
    fixes[`${raw.index}:${id}`]?.map((stack) => translateNote(stack, glossary)),
  );
}

/** The fixes whose class or package the data no longer has: the data changed, the fix must go. */
export function assertFixesUsed(classes: readonly RawClass[], fixes: ClassFixes['packages']): void {
  const packages = new Set(
    classes.flatMap((raw) =>
      (raw.starting_equipment_options[0]?.from.options ?? []).map(
        (_, index) => `${raw.index}:${packageId(index)}`,
      ),
    ),
  );
  for (const key of Object.keys(fixes)) {
    if (!packages.has(key)) {
      throw new Error(`The equipment fix "${key}" matches no starting equipment package`);
    }
  }
}

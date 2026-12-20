import type {
  Armor,
  ArmorCategory,
  Item,
  ItemContent,
  Money,
  Weapon,
  WeaponCategory,
  WeaponMastery,
  WeaponRange,
} from '../../../domain/rules/RuleProfile.ts';
import { feetToMeters, poundsToKilograms } from '../../../domain/shared/units.ts';
import { type Glossary, translate } from './glossary.ts';
import type { RawEquipment, RawRange } from './raw.ts';

export interface MappedEquipment {
  readonly items: Item[];
  readonly weapons: Weapon[];
  readonly armors: Armor[];
}

const ARMOR_CATEGORIES: Readonly<Record<string, ArmorCategory>> = {
  'light-armor': 'light',
  'medium-armor': 'medium',
  'heavy-armor': 'heavy',
  shields: 'shield',
};

const WEAPON_CATEGORIES: Readonly<Record<string, WeaponCategory>> = {
  'simple-weapons': 'simple',
  'martial-weapons': 'martial',
};

/**
 * Mistakes of the 5e-bits data against the SRD, by item id. The SRD lists the
 * hide armor with the medium armors.
 */
const CATEGORY_FIXES: Readonly<Record<string, { readonly from: string; readonly to: string }>> = {
  'hide-armor': { from: 'light-armor', to: 'medium-armor' },
};

/** Anything in one of these categories is also a tool. */
const TOOL_CATEGORIES: readonly string[] = [
  'artisans-tools',
  'other-tools',
  'gaming-sets',
  'musical-instruments',
];

/** The Dexterity cap the SRD gives to each armor category. */
const DEX_CAP: Readonly<Record<ArmorCategory, number | null>> = {
  light: null,
  medium: 2,
  heavy: 0,
  shield: 0,
};

function categoriesOf(raw: RawEquipment): string[] {
  const fix = CATEGORY_FIXES[raw.index];
  const listed = raw.equipment_categories.map(({ index }) => index);
  if (fix !== undefined && !listed.includes(fix.from)) {
    throw new Error(`The category fix for "${raw.index}" no longer applies`);
  }
  const fixed = listed.map((index) => (fix !== undefined && index === fix.from ? fix.to : index));
  const isTool = fixed.some((index) => TOOL_CATEGORIES.includes(index));
  return isTool && !fixed.includes('tools') ? [...fixed, 'tools'] : fixed;
}

function mapBase(raw: RawEquipment, glossary: Glossary): Item {
  const cost: Money | null = raw.cost
    ? { currencyId: raw.cost.unit, amount: raw.cost.quantity }
    : null;
  return {
    id: raw.index,
    name: translate(glossary, 'items', raw.index).name,
    categories: categoriesOf(raw),
    cost,
    weight: raw.weight ? poundsToKilograms(raw.weight) : null,
    bundleSize: raw.quantity ?? 1,
  };
}

function findCategory<T>(raw: RawEquipment, table: Readonly<Record<string, T>>, what: string): T {
  for (const index of categoriesOf(raw)) {
    const found = table[index];
    if (found !== undefined) {
      return found;
    }
  }
  throw new Error(`"${raw.index}" has no known ${what} category`);
}

function mapRange(range: RawRange | undefined, where: string): WeaponRange {
  if (range === undefined) {
    throw new Error(`Weapon "${where}" has no range`);
  }
  return {
    normal: feetToMeters(range.normal),
    long: range.long === undefined ? null : feetToMeters(range.long),
  };
}

function mapWeapon(raw: RawEquipment, base: Item, damage: NonNullable<RawEquipment['damage']>) {
  const properties = (raw.properties ?? []).map(({ index }) => index);
  const ranged = categoriesOf(raw).includes('ranged-weapons');
  const mastery = raw.mastery?.index ?? null;
  const weapon: Weapon = {
    ...base,
    category: findCategory(raw, WEAPON_CATEGORIES, 'weapon'),
    ranged,
    damage: damage.damage_dice,
    versatileDamage: raw.two_handed_damage?.damage_dice ?? null,
    damageType: damage.damage_type.index,
    properties,
    mastery: mastery as WeaponMastery | null,
    range: ranged ? mapRange(raw.range, raw.index) : null,
    thrownRange: raw.throw_range ? mapRange(raw.throw_range, raw.index) : null,
    ammunition: raw.ammunition?.index ?? null,
  };
  return weapon;
}

function mapArmor(
  raw: RawEquipment,
  base: Item,
  armorClass: NonNullable<RawEquipment['armor_class']>,
): Armor {
  const strength = raw.str_minimum ?? 0;
  const category = findCategory(raw, ARMOR_CATEGORIES, 'armor');
  const dexCap = armorClass.dex_bonus ? (armorClass.max_bonus ?? null) : 0;
  if (dexCap !== DEX_CAP[category]) {
    throw new Error(`Armor "${raw.index}" is ${category} but has a Dexterity cap of ${dexCap}`);
  }
  return {
    ...base,
    category,
    baseAc: armorClass.base,
    dexCap,
    strengthRequirement: strength > 0 ? strength : null,
    stealthDisadvantage: raw.stealth_disadvantage ?? false,
  };
}

function assertPackContents(
  raw: readonly RawEquipment[],
  packContents: Readonly<Record<string, readonly ItemContent[]>>,
): void {
  const known = new Set(raw.map(({ index }) => index));
  const gear = new Set(
    raw
      .filter(({ damage, armor_class }) => damage === undefined && armor_class === undefined)
      .map(({ index }) => index),
  );
  for (const [packId, contents] of Object.entries(packContents)) {
    if (!gear.has(packId)) {
      throw new Error(`The pack contents of "${packId}" name an item that is not gear`);
    }
    for (const { itemId } of contents) {
      if (!known.has(itemId)) {
        throw new Error(`The pack "${packId}" holds "${itemId}", which the equipment lacks`);
      }
    }
  }
}

export function mapEquipment(
  raw: readonly RawEquipment[],
  glossary: Glossary,
  packContents: Readonly<Record<string, readonly ItemContent[]>>,
): MappedEquipment {
  assertPackContents(raw, packContents);
  const items: Item[] = [];
  const weapons: Weapon[] = [];
  const armors: Armor[] = [];
  for (const entry of raw) {
    const base = mapBase(entry, glossary);
    if (entry.damage !== undefined) {
      weapons.push(mapWeapon(entry, base, entry.damage));
    } else if (entry.armor_class !== undefined) {
      armors.push(mapArmor(entry, base, entry.armor_class));
    } else {
      const contents = packContents[entry.index];
      items.push(contents === undefined ? base : { ...base, contents });
    }
  }
  return { items, weapons, armors };
}

export function usedCategories(raw: readonly RawEquipment[]): string[] {
  return [...new Set(raw.flatMap(categoriesOf))].sort();
}

import type {
  Attunement,
  MagicItem,
  MagicItemBase,
  MagicItemCategory,
  MagicItemCategoryId,
  MagicItemRarity,
  MagicItemRarityInfo,
  MagicItemVariant,
} from '../../../domain/rules/RuleProfile.ts';
import type { ClassFixes, VariantFix } from './fixes.ts';
import { type Glossary, translate } from './glossary.ts';
import type { RawMagicItem } from './raw.ts';

export class MagicItemDataError extends Error {
  constructor(itemId: string, problem: string) {
    super(`Magic item "${itemId}" ${problem}`);
    this.name = 'MagicItemDataError';
  }
}

const CATEGORY_BY_TYPE: ReadonlyMap<string, MagicItemCategoryId> = new Map([
  ['Armor', 'armor'],
  ['Weapon', 'weapon'],
  ['Potion', 'potion'],
  ['Ring', 'ring'],
  ['Rod', 'rod'],
  ['Scroll', 'scroll'],
  ['Staff', 'staff'],
  ['Wand', 'wand'],
  ['Wondrous Item', 'wondrous-item'],
]);

export type ConcreteRarity = Exclude<MagicItemRarity, 'varies'>;

/** The rarities a single item or version can have, from the common to the artifact. */
export const CONCRETE_RARITIES = [
  'common',
  'uncommon',
  'rare',
  'very-rare',
  'legendary',
  'artifact',
] as const satisfies readonly ConcreteRarity[];

const RARITY_BY_NAME: ReadonlyMap<string, ConcreteRarity> = new Map([
  ['Common', 'common'],
  ['Uncommon', 'uncommon'],
  ['Rare', 'rare'],
  ['Very Rare', 'very-rare'],
  ['Legendary', 'legendary'],
  ['Artifact', 'artifact'],
]);

/** Some versions state their bonus in the rarity: "Uncommon (+1)" is "Uncommon". */
const withoutBonus = (rarity: string): string => rarity.split(' (')[0] as string;

/** The rarity of an item that comes in several, in the data and in the profile. */
const VARIABLE_RARITY = 'Rarity Varies';

export function mapMagicItemCategories(glossary: Glossary): MagicItemCategory[] {
  return [...CATEGORY_BY_TYPE.values()].map((id) => ({
    id,
    name: translate(glossary, 'magicItemCategories', id).name,
  }));
}

export function mapMagicItemRarities(glossary: Glossary): MagicItemRarityInfo[] {
  const ids: readonly MagicItemRarity[] = [...CONCRETE_RARITIES, 'varies'];
  return ids.map((id) => ({ id, name: translate(glossary, 'magicItemRarities', id).name }));
}

function concreteRarity(itemId: string, name: string): ConcreteRarity {
  const rarity = RARITY_BY_NAME.get(name);
  if (rarity === undefined) {
    throw new MagicItemDataError(itemId, `has an unsupported rarity "${name}"`);
  }
  return rarity;
}

function rarityOf(raw: RawMagicItem, variants: readonly MagicItemVariant[]): MagicItemRarity {
  if (variants.length > 0 || raw.rarity.name === VARIABLE_RARITY) {
    return 'varies';
  }
  return concreteRarity(raw.index, raw.rarity.name);
}

/** The type line of the text: "Weapon (Longsword)" is the type "Weapon" and the base "Longsword". */
function parseTypeLine(raw: RawMagicItem): { readonly type: string; readonly base: string | null } {
  const line = raw.desc[0] as string;
  const open = line.indexOf(' (');
  if (open === -1) {
    return { type: line, base: null };
  }
  if (!line.endsWith(')')) {
    throw new MagicItemDataError(raw.index, `has an unreadable type "${line}"`);
  }
  return { type: line.slice(0, open), base: line.slice(open + 2, -1) };
}

function categoryOf(raw: RawMagicItem, type: string): MagicItemCategoryId {
  const category = CATEGORY_BY_TYPE.get(type);
  if (category === undefined) {
    throw new MagicItemDataError(raw.index, `has an unsupported type "${type}"`);
  }
  return category;
}

/** "Chain Mail" is the item "chain-mail". */
const slug = (name: string): string => name.toLowerCase().replaceAll(' ', '-');

function baseOf(
  raw: RawMagicItem,
  base: string | null,
  appliesTo: string | undefined,
  itemIds: ReadonlySet<string>,
): MagicItemBase | null {
  if (base === null) {
    if (appliesTo !== undefined) {
      throw new MagicItemDataError(raw.index, 'has a base in Spanish but no base');
    }
    return null;
  }
  if (base.startsWith('Any ')) {
    if (appliesTo === undefined) {
      throw new MagicItemDataError(raw.index, 'has no base in Spanish');
    }
    return { itemIds: [], description: appliesTo };
  }
  if (appliesTo !== undefined) {
    throw new MagicItemDataError(raw.index, 'has a base in Spanish it does not need');
  }
  const ids = base.split(/, or |, | or /).map(slug);
  for (const id of ids) {
    if (!itemIds.has(id)) {
      throw new MagicItemDataError(raw.index, `has the unknown base "${id}"`);
    }
  }
  return { itemIds: ids, description: null };
}

function attunementOf(raw: RawMagicItem, restriction: string | undefined): Attunement | null {
  if (!raw.attunement) {
    if (raw['limited-to'] !== undefined || restriction !== undefined) {
      throw new MagicItemDataError(raw.index, 'needs no attunement but has a restriction');
    }
    return null;
  }
  if (raw['limited-to'] === undefined) {
    if (restriction !== undefined) {
      throw new MagicItemDataError(raw.index, 'has a restriction it does not need');
    }
    return { restriction: null };
  }
  if (restriction === undefined) {
    throw new MagicItemDataError(raw.index, 'has no attunement restriction in Spanish');
  }
  return { restriction };
}

function variantsOf(
  raw: RawMagicItem,
  byId: ReadonlyMap<string, RawMagicItem>,
  glossary: Glossary,
  fixes: ClassFixes,
): MagicItemVariant[] {
  const fixed = Object.hasOwn(fixes.magicItemVariants, raw.index)
    ? (fixes.magicItemVariants[raw.index] as readonly VariantFix[])
    : [];
  if (fixed.length > 0 && raw.variants.length > 0) {
    throw new MagicItemDataError(raw.index, 'has variants in the data that the fix makes useless');
  }
  const listed = raw.variants.map(({ index }): VariantFix => {
    const variant = byId.get(index);
    if (variant === undefined) {
      throw new MagicItemDataError(raw.index, `lists the unknown variant "${index}"`);
    }
    return { id: index, rarity: concreteRarity(index, withoutBonus(variant.rarity.name)) };
  });
  return [...listed, ...fixed].map(({ id, rarity }) => ({
    id,
    name: translate(glossary, 'magicItemVariants', id).name,
    rarity,
  }));
}

export function mapMagicItem(
  raw: RawMagicItem,
  byId: ReadonlyMap<string, RawMagicItem>,
  itemIds: ReadonlySet<string>,
  glossary: Glossary,
  fixes: ClassFixes,
): MagicItem {
  const text = translate(glossary, 'magicItems', raw.index);
  const { type, base } = parseTypeLine(raw);
  const fixed = Object.hasOwn(fixes.magicItemRestrictions, raw.index)
    ? fixes.magicItemRestrictions[raw.index]
    : undefined;
  if (fixed !== undefined && text.restriction !== undefined) {
    throw new MagicItemDataError(
      raw.index,
      'has a restriction fix that the glossary makes useless',
    );
  }
  const variants = variantsOf(raw, byId, glossary, fixes);
  return {
    id: raw.index,
    name: text.name,
    category: categoryOf(raw, type),
    rarity: rarityOf(raw, variants),
    variants,
    attunement: attunementOf(raw, text.restriction ?? fixed),
    base: baseOf(raw, base, text.appliesTo, itemIds),
    description: text.description,
  };
}

/** Every magic item without its versions, by id; the versions are inside the item they belong to. */
export function mapMagicItems(
  raw: readonly RawMagicItem[],
  itemIds: ReadonlySet<string>,
  glossary: Glossary,
  fixes: ClassFixes,
): MagicItem[] {
  const byId = new Map(raw.map((item) => [item.index, item]));
  return raw
    .filter((item) => !item.variant)
    .map((item) => mapMagicItem(item, byId, itemIds, glossary, fixes))
    .sort((a, b) => a.id.localeCompare(b.id, 'en'));
}

/** Refuses a Spanish text of an item or version the data does not have: the data changed. */
export function assertMagicItemTextsUsed(
  raw: readonly RawMagicItem[],
  glossary: Glossary,
  fixes: ClassFixes,
): void {
  const used = {
    magicItems: new Set(raw.filter((item) => !item.variant).map(({ index }) => index)),
    magicItemVariants: new Set([
      ...raw.filter((item) => item.variant).map(({ index }) => index),
      ...Object.values(fixes.magicItemVariants).flatMap((variants) => variants.map(({ id }) => id)),
    ]),
    magicItemCategories: new Set<string>(CATEGORY_BY_TYPE.values()),
    magicItemRarities: new Set<string>([...CONCRETE_RARITIES, 'varies']),
  };
  for (const group of [
    'magicItems',
    'magicItemVariants',
    'magicItemCategories',
    'magicItemRarities',
  ] as const) {
    for (const id of Object.keys(glossary[group])) {
      if (!used[group].has(id)) {
        throw new Error(`The Spanish text "${id}" of ${group} matches no magic item`);
      }
    }
  }
}

/** Refuses a fix for an item that does not need it: the data changed. */
export function assertMagicItemFixesUsed(raw: readonly RawMagicItem[], fixes: ClassFixes): void {
  const limited = new Set(
    raw.filter((item) => item['limited-to'] !== undefined).map(({ index }) => index),
  );
  for (const id of Object.keys(fixes.magicItemRestrictions)) {
    if (!limited.has(id)) {
      throw new Error(`The restriction fix of "${id}" matches no magic item with a restriction`);
    }
  }
  const items = new Set(raw.filter((item) => !item.variant).map(({ index }) => index));
  for (const [id, variants] of Object.entries(fixes.magicItemVariants)) {
    if (!items.has(id)) {
      throw new Error(`The variants fix of "${id}" matches no magic item`);
    }
    if (variants.length === 0) {
      throw new Error(`The variants fix of "${id}" is empty`);
    }
  }
}

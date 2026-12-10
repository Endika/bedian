import type {
  EquipmentPackage,
  ItemReference,
  ItemStack,
  Money,
} from '../../../domain/rules/RuleProfile.ts';
import { type Glossary, translate } from './glossary.ts';
import type { RawEquipmentOption } from './raw.ts';

const CATEGORY_URL = '/equipment-categories/';

type SingleOption = Exclude<RawEquipmentOption, { option_type: 'multiple' }>;

function mapStack(option: Exclude<SingleOption, { option_type: 'money' }>, glossary: Glossary) {
  if (option.option_type === 'choice') {
    return {
      categoryId: option.choice.from.equipment_category.index,
      quantity: option.choice.choose,
    };
  }
  const { of, count } = option;
  const reference: ItemReference = of.url?.includes(CATEGORY_URL)
    ? { categoryId: of.index }
    : { itemId: of.index };
  const note =
    of.note === undefined ? {} : { note: translate(glossary, 'itemNotes', of.note).name };
  return { ...reference, quantity: count, ...note };
}

type Part = Exclude<RawEquipmentOption, { option_type: 'multiple' }>;
type MoneyPart = Extract<Part, { option_type: 'money' }>;

function partsOf(option: RawEquipmentOption, id: string, owner: string): Part[] {
  const parts = option.option_type === 'multiple' ? option.items : [option];
  return parts.map((part) => {
    if (part.option_type === 'multiple') {
      throw new Error(`${owner} equipment package "${id}" nests a group inside a group`);
    }
    return part;
  });
}

function packageMoney(parts: readonly Part[], id: string, owner: string): Money | null {
  const [money, ...others] = parts.filter(
    (part): part is MoneyPart => part.option_type === 'money',
  );
  if (others.length > 0) {
    throw new Error(`${owner} equipment package "${id}" has more than one sum of money`);
  }
  return money === undefined ? null : { currencyId: money.unit, amount: money.count };
}

function packageItems(parts: readonly Part[], glossary: Glossary): ItemStack[] {
  return parts.flatMap((part) => (part.option_type === 'money' ? [] : [mapStack(part, glossary)]));
}

/** Maps one alternative of a starting equipment list. `items` replaces what the source lists. */
export function mapPackage(
  option: RawEquipmentOption,
  id: string,
  owner: string,
  glossary: Glossary,
  items?: readonly ItemStack[],
): EquipmentPackage {
  const parts = partsOf(option, id, owner);
  return {
    id,
    items: items ?? packageItems(parts, glossary),
    money: packageMoney(parts, id, owner),
  };
}

/** The id of the alternative at this position of the list: a, b, c. */
export const packageId = (index: number): string => String.fromCharCode(97 + index);

/** The alternatives of a starting equipment list, named a, b, c. `fixFor` gives a package its fix. */
export function mapPackages(
  options: readonly RawEquipmentOption[],
  owner: string,
  glossary: Glossary,
  fixFor: (id: string) => readonly ItemStack[] | undefined = () => undefined,
): EquipmentPackage[] {
  return options.map((option, index) => {
    const id = packageId(index);
    return mapPackage(option, id, owner, glossary, fixFor(id));
  });
}

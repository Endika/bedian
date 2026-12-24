// Generated from src/application/character/wizard/equipment.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { EquipmentEntry } from '../../../domain/character/Character.ts';
import type {
  Background,
  CharacterClass,
  EquipmentPackage,
  Item,
  ItemStack,
  Money,
  RuleProfile,
} from '../../../domain/rules/RuleProfile.ts';
import { sum } from '../../../domain/shared/lists.ts';
import { formatMoney } from '../../compendium/format.ts';
import { catalogueOf, disambiguate, itemsOfReference, worthOf } from './catalogue.ts';
import type { WizardDraft } from './draft.ts';

export interface ChosenPackages {
  readonly classPackage: EquipmentPackage | null;
  readonly backgroundPackage: EquipmentPackage | null;
}

const pick = (packages: readonly EquipmentPackage[] | null, id: string | null) =>
  packages === null ? null : (packages.find((candidate) => candidate.id === id) ?? null);

export const chosenPackages = (
  draft: WizardDraft,
  klass: CharacterClass | null,
  background: Background | null,
): ChosenPackages => ({
  classPackage: pick(klass === null ? null : klass.startingEquipment, draft.classPackageId),
  backgroundPackage: pick(
    background === null ? null : background.equipment,
    draft.backgroundPackageId,
  ),
});

export const packagesOf = ({
  classPackage,
  backgroundPackage,
}: ChosenPackages): EquipmentPackage[] =>
  [classPackage, backgroundPackage].filter((found) => found !== null);

type CategoryStack = ItemStack & { readonly categoryId: string };

const isCategory = (stack: ItemStack): stack is CategoryStack => 'categoryId' in stack;

/** What the packages ask the person to pick: an item of a category. */
export interface CategoryPick {
  readonly categoryId: string;
  readonly options: readonly Item[];
}

export function categoryPicks(
  packages: readonly EquipmentPackage[],
  profile: RuleProfile,
): CategoryPick[] {
  const ids = packages.flatMap(({ items }) => items.filter(isCategory).map((s) => s.categoryId));
  return [...new Set(ids)].map((categoryId) => ({
    categoryId,
    options: itemsOfReference(profile, { categoryId }),
  }));
}

/** The categories of item the packages ask the person to pick from. */
export const packageCategories = (packages: readonly EquipmentPackage[]): string[] => [
  ...new Set(packages.flatMap(({ items }) => items.filter(isCategory).map((s) => s.categoryId))),
];

/** How many tools of the class the packages take as equipment, such as the monk's. */
const chosenToolCount = (packages: readonly EquipmentPackage[]): number =>
  sum(
    packages.flatMap(({ items }) =>
      items.flatMap((stack) => ('chosenTool' in stack ? [stack.quantity] : [])),
    ),
  );

export const budgetOf = (packages: readonly EquipmentPackage[], profile: RuleProfile): number =>
  sum(packages.flatMap(({ money }) => (money === null ? [] : [worthOf(profile, money)])));

export function costOf(draft: WizardDraft, profile: RuleProfile): number {
  const catalogue = catalogueOf(profile);
  return sum(
    draft.purchases.map(({ itemId, quantity }) => {
      const item = catalogue.find(({ id }) => id === itemId) as Item;
      return worthOf(profile, item.cost as Money) * Math.ceil(quantity / item.bundleSize);
    }),
  );
}

/** The coins left, in the denominations that prices and packages use, largest first. */
export function coinsOf(
  remaining: number,
  packages: readonly EquipmentPackage[],
  profile: RuleProfile,
): Record<string, number> {
  const used = new Set([
    ...catalogueOf(profile).map(({ cost }) => cost?.currencyId),
    ...packages.map(({ money }) => money?.currencyId),
  ]);
  const denominations = profile.currencies
    .filter(({ id }) => used.has(id))
    .sort((a, b) => b.valueInBase - a.valueInBase);
  const coins: Record<string, number> = {};
  let left = remaining;
  for (const { id, valueInBase } of denominations) {
    coins[id] = Math.floor(left / valueInBase);
    left -= (coins[id] as number) * valueInBase;
  }
  return coins;
}

interface Line {
  readonly itemId: string;
  readonly quantity: number;
  readonly equipped: boolean;
}

/** The items the character holds: those of the packages as picked, and what it bought, each item once. Every weapon is at hand, and the armour of the packages worn. */
export function equipmentOf(
  draft: WizardDraft,
  packages: readonly EquipmentPackage[],
  profile: RuleProfile,
): EquipmentEntry[] {
  const armorIds = profile.armors.map(({ id }) => id);
  const isWeapon = (itemId: string) => profile.weapons.some(({ id }) => id === itemId);
  const given: Omit<Line, 'equipped'>[] = packages.flatMap(({ items }) =>
    items.flatMap((stack) => {
      if (isCategory(stack)) {
        return Object.hasOwn(draft.categoryItems, stack.categoryId)
          ? [{ itemId: draft.categoryItems[stack.categoryId] as string, quantity: stack.quantity }]
          : [];
      }
      return 'chosenTool' in stack ? [] : [{ itemId: stack.itemId, quantity: stack.quantity }];
    }),
  );
  const tools = draft.toolIds
    .slice(0, chosenToolCount(packages))
    .map((itemId) => ({ itemId, quantity: 1 }));
  const lines: Line[] = [
    ...[...given, ...tools].map((line) => ({
      ...line,
      equipped: armorIds.includes(line.itemId) || isWeapon(line.itemId),
    })),
    ...draft.purchases.map((purchase) => ({ ...purchase, equipped: isWeapon(purchase.itemId) })),
  ];
  return [...new Set(lines.map(({ itemId }) => itemId))].map((itemId) => {
    const same = lines.filter((line) => line.itemId === itemId);
    return {
      itemId,
      quantity: sum(same.map(({ quantity }) => quantity)),
      equipped: same.some(({ equipped }) => equipped),
    };
  });
}

/** What is left of the money of the packages after the purchases, in base units. */
export function remainingOf(
  draft: WizardDraft,
  packages: readonly EquipmentPackage[],
  profile: RuleProfile,
): number {
  return budgetOf(packages, profile) - costOf(draft, profile);
}

/** The price of one bundle of an item, in base units; null for what is not sold. */
export const bundlePrice = (item: Item, profile: RuleProfile): number | null =>
  item.cost === null ? null : worthOf(profile, item.cost);

/** The coins as text, such as "18 po 5 pp"; "Sin monedas" when there are none. */
export function coinsText(
  coins: Readonly<Record<string, number>>,
  currencies: readonly { id: string; abbreviation: string }[],
): string {
  const parts = currencies
    .filter(({ id }) => Object.hasOwn(coins, id) && (coins[id] as number) > 0)
    .map(({ id }) => formatMoney({ currencyId: id, amount: coins[id] as number }, currencies));
  return parts.length === 0 ? 'Sin monedas' : parts.join(' ');
}

/** What the person holds, one line for each item as it is written ("Libro de historia ×2"), the same item once. */
export function equipmentLabels(
  draft: WizardDraft,
  packages: readonly EquipmentPackage[],
  profile: RuleProfile,
): string[] {
  const catalogue = catalogueOf(profile);
  const given = packages.flatMap(({ items }) =>
    items.flatMap((stack) => {
      if (isCategory(stack)) {
        return Object.hasOwn(draft.categoryItems, stack.categoryId)
          ? [
              {
                itemId: draft.categoryItems[stack.categoryId] as string,
                note: '',
                quantity: stack.quantity,
              },
            ]
          : [];
      }
      return 'chosenTool' in stack
        ? []
        : [{ itemId: stack.itemId, note: stack.note ?? '', quantity: stack.quantity }];
    }),
  );
  const lines = [
    ...given,
    ...draft.toolIds
      .slice(0, chosenToolCount(packages))
      .map((itemId) => ({ itemId, note: '', quantity: 1 })),
    ...draft.purchases.map(({ itemId, quantity }) => ({ itemId, note: '', quantity })),
  ];
  const names = disambiguate(
    lines.map(({ itemId }) => catalogue.find((item) => item.id === itemId) as Item),
    profile.itemCategories,
  );
  const keys = [...new Set(lines.map(({ itemId, note }) => `${itemId}|${note}`))];
  return keys.map((key) => {
    const [itemId, note] = key.split('|') as [string, string];
    const quantity = sum(
      lines
        .filter((line) => line.itemId === itemId && line.note === note)
        .map((line) => line.quantity),
    );
    const name = `${names.get(itemId)}${note === '' ? '' : ` ${note}`}`;
    return quantity > 1 ? `${name} ×${quantity}` : name;
  });
}

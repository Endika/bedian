// Generated from src/domain/mechanics/srd/creationEquipment.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { issue, issueIf, type ValidationIssue } from '../../character/ValidationIssue.ts';
import type { EquipmentPackage, ItemReference, ItemStack, Money } from '../../rules/RuleProfile.ts';
import { sum } from '../../shared/lists.ts';
import type { ResolvedCharacter } from './resolveCharacter.ts';

type Reference = ItemReference & { readonly quantity: number };

const isReference = (stack: ItemStack): stack is Reference =>
  'itemId' in stack || 'categoryId' in stack;

const keyOf = (reference: ItemReference): string =>
  'itemId' in reference ? `item:${reference.itemId}` : `category:${reference.categoryId}`;

/**
 * Whether the equipment of the character is what the alternatives it took give: each item of the
 * packages in the quantity they say, and what the coins of the alternatives bought, at the prices
 * of the list. What is held beyond that is not from the package, and the coins left must be
 * what the purchases left of the coins of the alternatives.
 */
export function equipmentIssues(resolved: ResolvedCharacter): ValidationIssue[] {
  const { character, firstClass, background, profile } = resolved;
  const { startingEquipment, purchases } = character.creation;
  const { classPackageId, backgroundPackageId } = startingEquipment;
  const wanted: readonly (readonly [EquipmentPackage | undefined, string])[] = [
    [
      firstClass.definition.startingEquipment.find(({ id }) => id === classPackageId),
      classPackageId,
    ],
    [background.equipment.find(({ id }) => id === backgroundPackageId), backgroundPackageId],
  ];
  const missingPackages = wanted
    .filter(([found]) => found === undefined)
    .map(([, id]) => issue('equipment-package-unknown', id));
  if (missingPackages.length > 0) {
    return missingPackages;
  }
  const packages = wanted.map(([found]) => found as EquipmentPackage);
  const catalogue = [...profile.items, ...profile.weapons, ...profile.armors];
  const categoriesOf = (itemId: string): readonly string[] =>
    catalogue.filter(({ id }) => id === itemId).flatMap(({ categories }) => categories);
  const references = [
    ...packages.flatMap(({ items }) => items.filter(isReference)),
    ...purchases.map(({ itemId, quantity }) => ({ itemId, quantity })),
  ];
  const covers = (reference: ItemReference, itemId: string): boolean =>
    'itemId' in reference
      ? reference.itemId === itemId
      : categoriesOf(itemId).includes(reference.categoryId);
  const needed = [...new Set(references.map(keyOf))].map((key) => {
    const group = references.filter((reference) => keyOf(reference) === key);
    return {
      reference: group[0] as Reference,
      quantity: sum(group.map((stack) => stack.quantity)),
    };
  });
  const missing = needed
    .filter(
      ({ reference, quantity }) =>
        sum(
          character.equipment
            .filter(({ itemId }) => covers(reference, itemId))
            .map((entry) => entry.quantity),
        ) < quantity,
    )
    .map(({ reference }) =>
      issue('equipment-missing', 'itemId' in reference ? reference.itemId : reference.categoryId),
    );
  const { toolIds, backgroundToolId } = character.proficiencies;
  const chosenCount = sum(
    packages.flatMap(({ items }) =>
      items.flatMap((stack) => ('chosenTool' in stack ? [stack.quantity] : [])),
    ),
  );
  const classTools = toolIds.slice(0, chosenCount);
  const held = character.equipment.map(({ itemId }) => itemId);
  const toolCategory =
    'categoryId' in background.toolProficiency ? background.toolProficiency.categoryId : null;
  const backgroundGivesTool = (packages[1] as EquipmentPackage).items.some(
    (stack) => 'categoryId' in stack && stack.categoryId === toolCategory,
  );
  const backgroundTools =
    backgroundGivesTool && backgroundToolId !== null ? [backgroundToolId] : [];
  const extras = character.equipment.filter(
    ({ itemId }) =>
      !classTools.includes(itemId) && !references.some((reference) => covers(reference, itemId)),
  );
  const value = ({ currencyId, amount }: Money): number =>
    amount *
    sum(profile.currencies.filter(({ id }) => id === currencyId).map((entry) => entry.valueInBase));
  const budget = sum(packages.flatMap(({ money }) => (money === null ? [] : [value(money)])));
  const sold = (itemId: string) =>
    catalogue.filter(({ id, cost }) => id === itemId && cost !== null);
  const cost = sum(
    purchases.flatMap(({ itemId, quantity }) =>
      sold(itemId).map(
        ({ cost: price, bundleSize }) => value(price as Money) * Math.ceil(quantity / bundleSize),
      ),
    ),
  );
  const coins = sum(
    Object.entries(character.coins).map(([currencyId, amount]) => value({ currencyId, amount })),
  );
  return [
    ...missing,
    ...classTools.filter((id) => !held.includes(id)).map((id) => issue('equipment-missing', id)),
    ...backgroundTools
      .filter((id) => !held.includes(id))
      .map((id) => issue('equipment-missing', id)),
    ...extras.map(({ itemId }) => issue('equipment-not-in-package', itemId)),
    ...purchases
      .filter(({ itemId }) => sold(itemId).length === 0)
      .map(({ itemId }) => issue('purchase-not-sold', itemId)),
    ...issueIf(cost > budget, 'equipment-over-budget', 'equipment', budget),
    ...issueIf(cost <= budget && cost + coins !== budget, 'coins-mismatch', 'coins', budget - cost),
  ];
}

// Generated from src/application/character/wizard/changes/equipment.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { RuleProfile } from '../../../../domain/rules/RuleProfile.ts';
import { catalogueOf, classOf, itemsOfReference } from '../catalogue.ts';
import type { WizardDraft } from '../draft.ts';
import { budgetOf, chosenPackages, costOf, packagesOf } from '../equipment.ts';
import { backgroundOf } from '../origin.ts';

/** The picks of the items a package asks for, without the categories that only the other package uses. */
export function withoutCategories(
  items: WizardDraft['categoryItems'],
  gone: readonly string[],
  kept: readonly string[],
): WizardDraft['categoryItems'] {
  return Object.fromEntries(
    Object.entries(items).filter(([id]) => kept.includes(id) || !gone.includes(id)),
  );
}

export function setPackage(
  draft: WizardDraft,
  which: 'class' | 'background',
  id: string,
  profile: RuleProfile,
): WizardDraft {
  const klass = classOf(profile, draft.classId);
  const background = backgroundOf(profile, draft.backgroundId);
  const offered = which === 'class' ? klass?.startingEquipment : background?.equipment;
  if (offered === undefined || !offered.some((candidate) => candidate.id === id)) return draft;
  return which === 'class'
    ? { ...draft, classPackageId: id }
    : { ...draft, backgroundPackageId: id };
}

/** The category of tools the background gives the pick of, which the equipment it gives takes the same tool from. */
export function toolCategoryOf(draft: WizardDraft, profile: RuleProfile): string | null {
  const background = backgroundOf(profile, draft.backgroundId);
  return background !== null && 'categoryId' in background.toolProficiency
    ? background.toolProficiency.categoryId
    : null;
}

export function setCategoryItem(
  draft: WizardDraft,
  categoryId: string,
  itemId: string,
  profile: RuleProfile,
): WizardDraft {
  if (!itemsOfReference(profile, { categoryId }).some(({ id }) => id === itemId)) return draft;
  const next = { ...draft, categoryItems: { ...draft.categoryItems, [categoryId]: itemId } };
  return toolCategoryOf(draft, profile) === categoryId
    ? { ...next, backgroundToolId: itemId }
    : next;
}

export function buy(draft: WizardDraft, itemId: string, profile: RuleProfile): WizardDraft {
  const item = catalogueOf(profile).find(({ id }) => id === itemId);
  if (item === undefined || item.cost === null) return draft;
  const held = draft.purchases.find((purchase) => purchase.itemId === itemId);
  const purchases =
    held === undefined
      ? [...draft.purchases, { itemId, quantity: item.bundleSize }]
      : draft.purchases.map((purchase) =>
          purchase.itemId === itemId
            ? { ...purchase, quantity: purchase.quantity + item.bundleSize }
            : purchase,
        );
  const next = { ...draft, purchases };
  const klass = classOf(profile, draft.classId);
  const packages = packagesOf(
    chosenPackages(draft, klass, backgroundOf(profile, draft.backgroundId)),
  );
  return costOf(next, profile) <= budgetOf(packages, profile) ? next : draft;
}

export function giveBack(draft: WizardDraft, itemId: string, profile: RuleProfile): WizardDraft {
  const item = catalogueOf(profile).find(({ id }) => id === itemId);
  const held = draft.purchases.find((purchase) => purchase.itemId === itemId);
  if (item === undefined || held === undefined) return draft;
  const left = held.quantity - item.bundleSize;
  return {
    ...draft,
    purchases:
      left > 0
        ? draft.purchases.map((purchase) =>
            purchase.itemId === itemId ? { ...purchase, quantity: left } : purchase,
          )
        : draft.purchases.filter((purchase) => purchase.itemId !== itemId),
  };
}

// Generated from src/application/character/wizard/catalogue.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type {
  CharacterClass,
  Feat,
  Item,
  ItemReference,
  Money,
  RuleProfile,
} from '../../../domain/rules/RuleProfile.ts';

/** Every item the profile sells or gives: gear, weapons and armor. */
export const catalogueOf = ({ items, weapons, armors }: RuleProfile): readonly Item[] => [
  ...items,
  ...weapons,
  ...armors,
];

export const itemsOfReference = (profile: RuleProfile, reference: ItemReference): readonly Item[] =>
  catalogueOf(profile).filter((item) =>
    'itemId' in reference
      ? item.id === reference.itemId
      : item.categories.includes(reference.categoryId),
  );

/** What the money is worth in the base currency of the profile. */
export function worthOf(profile: RuleProfile, { currencyId, amount }: Money): number {
  const found = profile.currencies.find(({ id }) => id === currencyId);
  return amount * (found as { valueInBase: number }).valueInBase;
}

export const classOf = (profile: RuleProfile, id: string | null): CharacterClass | null =>
  profile.classes.find((candidate) => candidate.id === id) ?? null;

export const featOf = (profile: RuleProfile, id: string): Feat =>
  profile.feats.find((candidate) => candidate.id === id) as Feat;

/**
 * The names to show for these items: the plain name, and where several share it (Bastón, Vara) the
 * category that only that one belongs to, in parentheses.
 */
export function disambiguate(
  items: readonly Item[],
  categories: readonly { readonly id: string; readonly name: string }[],
): Map<string, string> {
  return new Map(
    items.map((item) => {
      const twins = items.filter((other) => other.name === item.name && other.id !== item.id);
      const own = item.categories.find((category) =>
        twins.every((twin) => !twin.categories.includes(category)),
      );
      const category = categories.find(({ id }) => id === own);
      return [
        item.id,
        twins.length === 0 || category === undefined
          ? item.name
          : `${item.name} (${category.name.toLowerCase()})`,
      ];
    }),
  );
}

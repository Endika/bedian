import type { RuleProfile } from '../../../domain/rules/RuleProfile';
import {
  compareNames,
  matchesTokens,
  normalizeText,
  searchTokens,
} from '../../compendium/normalize';
import { catalogueOf, disambiguate } from '../wizard/catalogue';

export interface AddableItem {
  readonly id: string;
  readonly label: string;
}

/** How many matches the list of items to add shows at most. */
export const ADDABLE_PAGE = 30;

/** The items of the equipment catalogue of the profile whose Spanish name matches the words typed, by name, with the names that repeat told apart. */
export function addableItems(
  profile: RuleProfile,
  query: string,
): { readonly items: readonly AddableItem[]; readonly total: number } {
  const tokens = searchTokens(query);
  const catalogue = catalogueOf(profile);
  const labels = disambiguate(catalogue, profile.itemCategories);
  const found = catalogue
    .filter(({ name }) => matchesTokens(normalizeText(name), tokens))
    .map(({ id }) => ({ id, name: labels.get(id) as string }))
    .sort(compareNames);
  return {
    items: found.slice(0, ADDABLE_PAGE).map(({ id, name }) => ({ id, label: name })),
    total: found.length,
  };
}

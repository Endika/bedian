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

export const ADDABLE_PAGE = 30;

export type Addables = { readonly items: readonly AddableItem[]; readonly total: number };

function addablesOf(
  found: readonly { readonly id: string; readonly name: string }[],
  query: string,
  label: (id: string) => string,
): Addables {
  const tokens = searchTokens(query);
  const matching = found
    .filter(({ name }) => matchesTokens(normalizeText(name), tokens))
    .map(({ id }) => ({ id, name: label(id) }))
    .sort(compareNames);
  return {
    items: matching.slice(0, ADDABLE_PAGE).map(({ id, name }) => ({ id, label: name })),
    total: matching.length,
  };
}

export function addableItems(profile: RuleProfile, query: string): Addables {
  const catalogue = catalogueOf(profile);
  const labels = disambiguate(catalogue, profile.itemCategories);
  return addablesOf(catalogue, query, (id) => labels.get(id) as string);
}

export function addableSpells({ spells }: Pick<RuleProfile, 'spells'>, query: string): Addables {
  const labels = new Map(
    spells.map(({ id, name, level }) => [
      id,
      `${name} (${level === 0 ? 'truco' : `nivel ${level}`})`,
    ]),
  );
  return addablesOf(spells, query, (id) => labels.get(id) as string);
}

// Generated from src/application/compendium/criteria.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { matchesTokens, normalizeText, searchTokens } from './normalize.ts';

export interface FacetOption {
  readonly value: string;
  readonly label: string;
}

/** A filter of a list: a choice among options, or an on/off switch when it has none. */
export interface Facet<T> {
  readonly key: string;
  readonly label: string;
  readonly options: readonly FacetOption[];
  matches(entry: T, value: string): boolean;
}

export interface Criteria {
  readonly query: string;
  readonly values: Readonly<Record<string, string>>;
}

export interface Searchable {
  readonly id: string;
  readonly name: string;
}

const QUERY_KEY = 'q';
const SWITCH_ON = '1';

export function isSwitch(facet: { readonly options: readonly FacetOption[] }): boolean {
  return facet.options.length === 0;
}

function acceptedValue<T>(facet: Facet<T>, raw: string | undefined): string {
  if (isSwitch(facet)) return raw === SWITCH_ON ? SWITCH_ON : '';
  return facet.options.find((option) => option.value === raw)?.value ?? '';
}

export function readCriteria<T>(
  params: Readonly<Record<string, string | undefined>>,
  facets: readonly Facet<T>[],
): Criteria {
  const values: Record<string, string> = {};
  for (const facet of facets) {
    const value = acceptedValue(facet, params[facet.key]);
    if (value !== '') values[facet.key] = value;
  }
  return { query: params[QUERY_KEY] ?? '', values };
}

export function criteriaToSearch(criteria: Criteria): string {
  const params = new URLSearchParams();
  if (criteria.query.trim() !== '') params.set(QUERY_KEY, criteria.query);
  for (const [key, value] of Object.entries(criteria.values)) params.set(key, value);
  const text = params.toString();
  return text === '' ? '' : `?${text}`;
}

export function withFacetValue(criteria: Criteria, key: string, value: string): Criteria {
  const { [key]: _dropped, ...rest } = criteria.values;
  return { query: criteria.query, values: value === '' ? rest : { ...rest, [key]: value } };
}

export function hasCriteria(criteria: Criteria): boolean {
  return criteria.query.trim() !== '' || Object.keys(criteria.values).length > 0;
}

function haystack(entry: Searchable): string {
  return normalizeText(`${entry.name} ${entry.id.replaceAll('-', ' ')}`);
}

export function applyCriteria<T extends Searchable>(
  entries: readonly T[],
  facets: readonly Facet<T>[],
  criteria: Criteria,
): T[] {
  const tokens = searchTokens(criteria.query);
  const active = facets.flatMap((facet) => {
    const value = criteria.values[facet.key];
    return value === undefined ? [] : [{ facet, value }];
  });
  return entries.filter(
    (entry) =>
      matchesTokens(haystack(entry), tokens) &&
      active.every(({ facet, value }) => facet.matches(entry, value)),
  );
}

import { expect, test } from 'vitest';
import {
  applyCriteria,
  criteriaToSearch,
  type Facet,
  hasCriteria,
  readCriteria,
  withFacetValue,
} from '../../../src/application/compendium/criteria';

type Thing = { id: string; name: string; size: number; tags: string[] };

const things: Thing[] = [
  { id: 'fire-bolt', name: 'Rayo de fuego', size: 1, tags: ['a'] },
  { id: 'acid-arrow', name: 'Flecha ácida', size: 2, tags: ['a', 'b'] },
  { id: 'frost', name: 'Escarcha', size: 2, tags: ['b'] },
];

const size: Facet<Thing> = {
  key: 'size',
  label: 'Tamaño',
  options: [
    { value: '1', label: 'Uno' },
    { value: '2', label: 'Dos' },
  ],
  matches: (thing, value) => thing.size === Number(value),
};
const tagB: Facet<Thing> = {
  key: 'b',
  label: 'Etiqueta B',
  options: [],
  matches: (thing) => thing.tags.includes('b'),
};
const facets = [size, tagB];

test('reads the query and the valid facet values from the URL parameters', () => {
  expect(readCriteria({ q: 'fuego', size: '2', b: '1' }, facets)).toEqual({
    query: 'fuego',
    values: { size: '2', b: '1' },
  });
});

test('drops what the facets do not accept', () => {
  expect(readCriteria({ size: '9', b: 'si', other: 'x' }, facets)).toEqual({
    query: '',
    values: {},
  });
  expect(readCriteria({ size: '', b: '0' }, facets)).toEqual({ query: '', values: {} });
  expect(readCriteria({}, facets)).toEqual({ query: '', values: {} });
});

test('writes only what is set, query first', () => {
  expect(criteriaToSearch({ query: '', values: {} })).toBe('');
  expect(criteriaToSearch({ query: '   ', values: {} })).toBe('');
  expect(criteriaToSearch({ query: 'bola de fuego', values: { size: '2', b: '1' } })).toBe(
    '?q=bola+de+fuego&size=2&b=1',
  );
  expect(criteriaToSearch({ query: '', values: { size: '1' } })).toBe('?size=1');
});

test('setting a facet value replaces it and an empty one removes it', () => {
  const base = { query: 'x', values: { size: '1', b: '1' } };
  expect(withFacetValue(base, 'size', '2')).toEqual({ query: 'x', values: { b: '1', size: '2' } });
  expect(withFacetValue(base, 'size', '')).toEqual({ query: 'x', values: { b: '1' } });
  expect(withFacetValue(base, 'c', '1').values).toEqual({ size: '1', b: '1', c: '1' });
});

test('criteria are active with a query or a value', () => {
  expect(hasCriteria({ query: '', values: {} })).toBe(false);
  expect(hasCriteria({ query: '  ', values: {} })).toBe(false);
  expect(hasCriteria({ query: 'a', values: {} })).toBe(true);
  expect(hasCriteria({ query: '', values: { size: '1' } })).toBe(true);
});

test('the id, with its hyphens read as spaces, is searched along with the name', () => {
  const found = applyCriteria(things, [], { query: 'fire bolt', values: {} });
  expect(found.map((thing) => thing.id)).toEqual(['fire-bolt']);
  expect(applyCriteria(things, [], { query: 'rebo', values: {} })).toEqual([]);
});

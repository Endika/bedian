import { expect, test } from 'vitest';
import { catalog } from '../../src/content/catalog';
import { isValidCatalogEntry } from '../../src/domain/catalog/CatalogEntry';

test('the three example adventures are valid entries', () => {
  expect(catalog).toHaveLength(3);
  expect(catalog.every(isValidCatalogEntry)).toBe(true);
});

test('adventures have unique slugs', () => {
  expect(new Set(catalog.map((entry) => entry.slug)).size).toBe(catalog.length);
});

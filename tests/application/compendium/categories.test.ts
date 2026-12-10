import { expect, test } from 'vitest';
import {
  CATEGORIES,
  categoryBySlug,
  categoryCrumb,
  categoryPath,
  compendiumPath,
  pathFor,
} from '../../../src/application/compendium/categories';

test('the hub lists the nine categories in order', () => {
  expect(CATEGORIES.map((category) => category.title)).toEqual([
    'Conjuros',
    'Bestiario',
    'Objetos mágicos',
    'Equipo',
    'Clases',
    'Especies',
    'Trasfondos',
    'Dotes',
    'Reglas',
  ]);
  expect(CATEGORIES.map((category) => category.id)).toEqual([
    'spells',
    'monsters',
    'magic-items',
    'equipment',
    'classes',
    'species',
    'backgrounds',
    'feats',
    'rules',
  ]);
});

test('slugs are unique and find their category', () => {
  expect(new Set(CATEGORIES.map((category) => category.slug)).size).toBe(CATEGORIES.length);
  expect(categoryBySlug('objetos-magicos')?.id).toBe('magic-items');
  expect(categoryBySlug('bestiario')?.title).toBe('Bestiario');
  expect(categoryBySlug('nada')).toBeUndefined();
});

test('paths', () => {
  expect(compendiumPath()).toBe('/compendio');
  expect(compendiumPath('a', 'b')).toBe('/compendio/a/b');
  expect(categoryPath('spells')).toBe('/compendio/conjuros');
  expect(pathFor('monsters', 'goblin')).toBe('/compendio/bestiario/goblin');
  expect(categoryCrumb('feats')).toEqual({ label: 'Dotes', path: '/compendio/dotes' });
});

test('every category has a lead sentence', () => {
  for (const category of CATEGORIES) expect(category.lead.endsWith('.')).toBe(true);
});

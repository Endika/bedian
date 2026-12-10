import { expect, test } from 'vitest';
import {
  compareNames,
  matchesTokens,
  normalizeText,
  searchTokens,
} from '../../../src/application/compendium/normalize';

test('normalising drops accents and case', () => {
  expect(normalizeText('Salpicadura ÁCIDA')).toBe('salpicadura acida');
  expect(normalizeText('Ñandú')).toBe('nandu');
});

test('tokens split on any whitespace and ignore blanks', () => {
  expect(searchTokens('  Bola\t de   Fuego ')).toEqual(['bola', 'de', 'fuego']);
  expect(searchTokens('')).toEqual([]);
  expect(searchTokens('   ')).toEqual([]);
});

test('every token has to be in the text', () => {
  expect(matchesTokens('bola de fuego', ['bola', 'fuego'])).toBe(true);
  expect(matchesTokens('bola de fuego', ['bola', 'hielo'])).toBe(false);
  expect(matchesTokens('bola de fuego', ['hielo', 'bola'])).toBe(false);
  expect(matchesTokens('bola de fuego', [])).toBe(true);
});

test('names sort the Spanish way, accented letters next to their plain ones', () => {
  const names = ['Zarpa', 'Ábaco', 'Ñu', 'Nube', 'abeja'].map((name) => ({ name }));
  expect(names.sort(compareNames).map((n) => n.name)).toEqual([
    'Ábaco',
    'abeja',
    'Nube',
    'Ñu',
    'Zarpa',
  ]);
});

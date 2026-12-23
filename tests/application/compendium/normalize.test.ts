import { expect, test } from 'vitest';
import { searchTokens } from '../../../src/application/compendium/normalize';

test('tokens split on any whitespace and ignore blanks', () => {
  expect(searchTokens('  Bola\t de   Fuego ')).toEqual(['bola', 'de', 'fuego']);
  expect(searchTokens('')).toEqual([]);
  expect(searchTokens('   ')).toEqual([]);
});

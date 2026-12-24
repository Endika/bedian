import { expect, test } from 'vitest';
import { byLabel, searchTokens } from '../../../src/application/compendium/normalize';

test('tokens split on any whitespace and ignore blanks', () => {
  expect(searchTokens('  Bola\t de   Fuego ')).toEqual(['bola', 'de', 'fuego']);
  expect(searchTokens('')).toEqual([]);
  expect(searchTokens('   ')).toEqual([]);
});

test('the options of a list go in Spanish order, and the ones given stay as they were', () => {
  const given = [{ label: 'Zorro' }, { label: 'Ávila' }, { label: 'Barco' }];
  expect(byLabel(given).map(({ label }) => label)).toStrictEqual(['Ávila', 'Barco', 'Zorro']);
  expect(given[0]).toStrictEqual({ label: 'Zorro' });
});

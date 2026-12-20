import { describe, expect, test } from 'vitest';
import { damageName, SAVED_WORD } from '../../../src/application/effects/effectWords';

describe('the words of the effects', () => {
  test('a saving throw that is passed is told as it is in the log', () => {
    expect(SAVED_WORD).toBe('Supera');
  });

  test.each([
    ['fire', 'fuego'],
    ['cold', 'frío'],
    ['poison', 'veneno'],
    ['acid', 'ácido'],
    ['necrotic', 'necrótico'],
  ])('%s is called %s on its own', (id, name) => {
    expect(damageName(id)).toBe(name);
  });

  test('a type the table does not know is called by its id', () => {
    expect(damageName('mystery')).toBe('mystery');
  });
});

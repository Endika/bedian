import { expect, test } from 'vitest';
import { counted, plural } from '../../../src/application/shared/plural';

test('one is said in singular, and anything else in plural', () => {
  expect([0, 1, 2].map((n) => counted(n, 'casilla', 'casillas'))).toStrictEqual([
    '0 casillas',
    '1 casilla',
    '2 casillas',
  ]);
  expect(plural(1, 'Falta', 'Faltan')).toBe('Falta');
});

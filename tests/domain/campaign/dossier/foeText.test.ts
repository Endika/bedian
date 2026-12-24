import { describe, expect, test } from 'vitest';
import { foePartOf, parseFoePart } from '../../../../src/domain/campaign/dossier/foeText';

describe('a part of the foes of an encounter', () => {
  test.each([
    ['3 × Rata gigante', { count: 3, name: 'Rata gigante' }],
    [
      '1 × Jefe goblin (Gorrak el Desterrado)',
      { count: 1, name: 'Jefe goblin', called: 'Gorrak el Desterrado' },
    ],
    ['12 × Gul', { count: 12, name: 'Gul' }],
  ])('%s is read and written back', (text, part) => {
    expect(parseFoePart(text)).toStrictEqual(part);
    expect(foePartOf(part)).toBe(text);
  });

  test.each(['Gul', '0 × Gul', '100 × Gul', '2 x Gul', 'son 2 × Gul'])('%s is not one', (text) => {
    expect(parseFoePart(text)).toBeNull();
  });

  test('brackets that hold no name, or are not at the end, are left in the creature', () => {
    expect(parseFoePart('1 × Gul ()')?.name).toBe('Gul ()');
    expect(parseFoePart('1 × Gul ( Oriol)')?.name).toBe('Gul ( Oriol)');
    expect(parseFoePart('1 × Gul (Oriol) viejo')?.name).toBe('Gul (Oriol) viejo');
  });
});

import { describe, expect, test } from 'vitest';
import { attackChoices, attackWhy } from '../../../src/application/combat/attackChoices';
import type { WeaponAttackStats } from '../../../src/domain/character/DerivedStats';

const sword: WeaponAttackStats = {
  weaponId: 'longsword',
  name: 'Espada larga',
  bonus: 5,
  damage: '1d8+3',
  damageTypeId: 'slashing',
  ranged: false,
  reachFeet: 5,
  normalFeet: null,
  longFeet: null,
  light: false,
};

const types = [
  { id: 'slashing', name: 'Cortante' },
  { id: 'bludgeoning', name: 'Contundente' },
];

describe('the attacks of a sheet as a list', () => {
  test('read «Espada larga +5, 1d8+3 cortante»', () => {
    expect(attackChoices([sword], types)).toStrictEqual([
      {
        id: 'longsword',
        name: 'Espada larga',
        label: 'Espada larga +5, 1d8+3 cortante',
        source: { weaponId: 'longsword' },
      },
    ]);
  });

  test('keep the order of the sheet, and show a negative bonus with its sign', () => {
    const fist: WeaponAttackStats = {
      ...sword,
      weaponId: 'unarmed-strike',
      name: 'Ataque sin armas',
      bonus: -1,
      damage: '1',
      damageTypeId: 'bludgeoning',
    };
    expect(attackChoices([sword, fist], types).map(({ label }) => label)).toStrictEqual([
      'Espada larga +5, 1d8+3 cortante',
      'Ataque sin armas −1, 1 contundente',
    ]);
  });

  test('name the damage by its id when the profile does not know it', () => {
    expect(attackChoices([sword], [])[0]?.label).toBe('Espada larga +5, 1d8+3 slashing');
  });

  test('are none for no attacks', () => {
    expect(attackChoices([], types)).toStrictEqual([]);
  });
});

describe('why «Atacar» cannot be used', () => {
  test('is what the turn lacks first of all', () => {
    expect(attackWhy('sin ataques', 'failed')).toBe('sin ataques');
    expect(attackWhy('sin ataques', 'loading')).toBe('sin ataques');
    expect(attackWhy('sin ataques', 'ready')).toBe('sin ataques');
  });

  test('is the sheet, while it is read or when it cannot be', () => {
    expect(attackWhy(null, 'loading')).toBe('Leyendo tu hoja de personaje…');
    expect(attackWhy(null, 'failed')).toBe('No se ha podido leer tu hoja de personaje.');
  });

  test('is nothing when the sheet is read and the turn has what it takes', () => {
    expect(attackWhy(null, 'ready')).toBeNull();
  });
});

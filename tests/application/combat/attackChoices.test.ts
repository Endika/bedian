import { describe, expect, test } from 'vitest';
import { attackChoices, attackWhy } from '../../../src/application/combat/attackChoices';
import type {
  ExtraDamageStats,
  WeaponAttackStats,
} from '../../../src/domain/character/DerivedStats';

const sword: WeaponAttackStats = {
  weaponId: 'longsword',
  name: 'Espada larga',
  bonus: 5,
  damage: '1d8+3',
  damageTypeId: 'slashing',
  ranged: false,
  byStrength: true,
  sneaky: false,
  reachFeet: 5,
  normalFeet: null,
  longFeet: null,
  light: false,
};

const types = {
  damageTypes: [
    { id: 'slashing', name: 'Cortante', examples: '' },
    { id: 'bludgeoning', name: 'Contundente', examples: '' },
  ],
  creatureTypes: [{ id: 'dragon', name: 'Dragón' }],
};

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

  test('say what else a homebrew weapon does, and to whom', () => {
    const extra = (against: ExtraDamageStats['against']): ExtraDamageStats => ({
      dice: '1d6',
      damageTypeId: 'slashing',
      against,
    });
    const labelOf = (...extraDamage: ExtraDamageStats[]) =>
      attackChoices([{ ...sword, extraDamage }], types)[0]?.label;
    expect(labelOf(extra({ kind: 'type', creatureTypeId: 'dragon' }), extra(null))).toBe(
      'Espada larga +5, 1d8+3 cortante y 1d6 cortante contra dragón y 1d6 cortante',
    );
    expect(labelOf(extra({ kind: 'words', text: 'goblins' }))).toBe(
      'Espada larga +5, 1d8+3 cortante y 1d6 cortante contra goblins',
    );
  });

  test('name the damage by its id when the profile does not know it', () => {
    expect(attackChoices([sword], { damageTypes: [], creatureTypes: [] })[0]?.label).toBe(
      'Espada larga +5, 1d8+3 slashing',
    );
  });
});

describe('why «Atacar» cannot be used', () => {
  test('is the sheet, while it is read or when it cannot be', () => {
    expect(attackWhy('loading')).toBe('Leyendo tu hoja de personaje…');
    expect(attackWhy('failed')).toBe('No se ha podido leer tu hoja de personaje.');
  });

  test('is nothing once the sheet is read', () => {
    expect(attackWhy('ready')).toBeNull();
  });
});

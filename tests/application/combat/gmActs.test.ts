import { describe, expect, test } from 'vitest';
import {
  attackAct,
  BLANK_ATTACK,
  BLANK_SAVE,
  customAttack,
  customSave,
  entryAttacks,
  entrySaves,
  type SaveForm,
  saveAct,
  saveResultText,
} from '../../../src/application/combat/gmActs';
import type { MonsterEntry } from '../../../src/domain/rules/RuleProfile';
import { monster } from '../../fakes/compendiumData';

const entry = (name: string, changes: Partial<MonsterEntry> = {}): MonsterEntry => ({
  name,
  description: '',
  attack: null,
  save: null,
  ...changes,
});

const attack = (bonus: number, damage: { dice: string; damageTypeId: string }[] = []) => ({
  range: 'melee' as const,
  bonus,
  reachMetres: 1.5,
  normalMetres: null,
  longMetres: null,
  damage,
});

const types = [
  { id: 'slashing', name: 'Cortante' },
  { id: 'fire', name: 'Fuego' },
];
const abilities = [
  { id: 'dex', name: 'Destreza' },
  { id: 'con', name: 'Constitución' },
];

describe('the attacks of a stat block', () => {
  const drake = monster({
    id: 'drake',
    name: 'Draco',
    actions: [
      entry('Cimitarra', { attack: attack(4, [{ dice: '1d6+2', damageTypeId: 'slashing' }]) }),
      entry('Mirada'),
      entry('Garra', { attack: attack(-1) }),
      entry('Llama', {
        attack: attack(5, [
          { dice: '1d8', damageTypeId: 'fire' },
          { dice: '2', damageTypeId: 'acid' },
        ]),
      }),
    ],
    bonusActions: [entry('Mordisco', { attack: attack(3, [{ dice: '1', damageTypeId: 'fire' }]) })],
    reactions: [entry('Parada', { attack: attack(2) })],
  });

  test('are read with their bonus and damage, those with no roll to hit left out', () => {
    expect(entryAttacks(drake, types)).toStrictEqual([
      {
        id: 'action:Cimitarra',
        name: 'Cimitarra',
        economy: 'action',
        label: 'Cimitarra +4, 1d6+2 cortante',
      },
      { id: 'action:Garra', name: 'Garra', economy: 'action', label: 'Garra −1' },
      {
        id: 'action:Llama',
        name: 'Llama',
        economy: 'action',
        label: 'Llama +5, 1d8 fuego + 2 acid',
      },
      {
        id: 'bonus:Mordisco',
        name: 'Mordisco',
        economy: 'bonus',
        label: 'Mordisco +3, 1 fuego (adicional)',
      },
      { id: 'reaction:Parada', name: 'Parada', economy: 'reaction', label: 'Parada +2 (reacción)' },
    ]);
  });

  test('are none for a stat block that makes no roll to hit', () => {
    expect(entryAttacks(monster({ id: 'x', name: 'X' }), types)).toStrictEqual([]);
  });
});

describe('the saving throws of a stat block', () => {
  const save = (abilityId: 'dex' | 'wis', dc: number, half: boolean, dice = '') => ({
    abilityId,
    dc,
    halfOnSuccess: half,
    damage: dice === '' ? [] : [{ dice, damageTypeId: 'fire' }],
  });
  const drake = monster({
    id: 'drake',
    name: 'Draco',
    actions: [
      entry('Aliento', { save: save('dex', 13, true, '2d6') }),
      entry('Rugido', { save: save('wis', 11, false) }),
      entry('Cimitarra', { attack: attack(4) }),
    ],
    bonusActions: [entry('Chorro', { save: save('dex', 9, false, '1d4') })],
  });

  test('say the ability, the difficulty, the damage and whether a success halves it', () => {
    expect(entrySaves(drake, abilities, types)).toStrictEqual([
      {
        id: 'action:Aliento',
        name: 'Aliento',
        economy: 'action',
        label: 'Aliento: salvación de Destreza CD 13, 2d6 fuego, mitad si la supera',
      },
      {
        id: 'action:Rugido',
        name: 'Rugido',
        economy: 'action',
        label: 'Rugido: salvación de wis CD 11',
      },
      {
        id: 'bonus:Chorro',
        name: 'Chorro',
        economy: 'bonus',
        label: 'Chorro: salvación de Destreza CD 9, 1d4 fuego (adicional)',
      },
    ]);
  });
});

describe('an attack made up on the spot', () => {
  const form = { ...BLANK_ATTACK, bonus: '+5', damage: '2d6+3', damageTypeId: 'fire' };
  const bad = (changes: Partial<typeof form>) => customAttack({ ...form, ...changes });

  test('is what the form holds, with the bonus read as a number and the damage trimmed', () => {
    expect(customAttack({ ...form, damage: ' 2d6+3 ', range: 'ranged' })).toStrictEqual({
      ok: true,
      value: { bonus: 5, damage: '2d6+3', damageTypeId: 'fire', range: 'ranged' },
    });
    expect(customAttack({ ...form, bonus: ' -4 ' })).toMatchObject({ value: { bonus: -4 } });
    expect(customAttack({ ...form, bonus: '0' })).toMatchObject({ value: { bonus: 0 } });
  });

  test('takes a bonus of a hundred at most, either way, and only a whole number', () => {
    expect(bad({ bonus: '100' }).ok).toBe(true);
    expect(bad({ bonus: '-100' }).ok).toBe(true);
    for (const bonus of ['101', '-101', '', 'a', '1.5', '1 2', 'a1', '1a']) {
      expect(bad({ bonus })).toStrictEqual({
        ok: false,
        message: 'El bonificador es un número entero, de -100 a 100.',
      });
    }
  });

  test('takes damage of dice and constants, or a number, of forty characters at most', () => {
    for (const damage of ['5', '1d4', '2d6+3', '1d8-1', '2d6+1d4+2', '9'.repeat(40)]) {
      expect(bad({ damage }).ok).toBe(true);
    }
    for (const damage of [
      '',
      '   ',
      'nada',
      '2d6>3',
      '2d20kh1',
      '1d6[6]',
      '9'.repeat(41),
      '5a',
      'a5',
      `1d6${'+1'.repeat(20)}`,
    ]) {
      expect(bad({ damage })).toStrictEqual({
        ok: false,
        message: 'El daño son dados como 2d6+3, o un número.',
      });
    }
  });

  test('asks for the type of the damage', () => {
    expect(bad({ damageTypeId: '' })).toStrictEqual({
      ok: false,
      message: 'Elige el tipo de daño.',
    });
  });

  test('says the bonus first when the bonus and the damage are wrong', () => {
    expect(bad({ bonus: 'x', damage: '', damageTypeId: '' })).toMatchObject({
      message: 'El bonificador es un número entero, de -100 a 100.',
    });
    expect(bad({ damage: '', damageTypeId: '' })).toMatchObject({
      message: 'El daño son dados como 2d6+3, o un número.',
    });
  });
});

describe('a saving throw made up on the spot', () => {
  const form: SaveForm = {
    ...BLANK_SAVE,
    abilityId: 'dex',
    dc: '14',
    damage: '3d6',
    damageTypeId: 'fire',
    halfOnSuccess: true,
    conditionId: 'prone',
  };
  const made = (changes: Partial<typeof form>) => customSave({ ...form, ...changes });

  test('is what the form holds', () => {
    expect(made({})).toStrictEqual({
      ok: true,
      value: {
        abilityId: 'dex',
        dc: 14,
        damage: '3d6',
        damageTypeId: 'fire',
        halfOnSuccess: true,
        conditionId: 'prone',
      },
    });
  });

  test('has no damage, no type and no half when the form has no damage, and no condition when none is chosen', () => {
    expect(made({ damage: ' ', damageTypeId: 'fire', conditionId: '' })).toStrictEqual({
      ok: true,
      value: {
        abilityId: 'dex',
        dc: 14,
        damage: null,
        damageTypeId: null,
        halfOnSuccess: false,
        conditionId: null,
      },
    });
  });

  test('does not ask for a type when there is no damage', () => {
    expect(made({ damage: '', damageTypeId: '' })).toMatchObject({
      ok: true,
      value: { damage: null, damageTypeId: null },
    });
  });

  test('keeps the half when there is damage and drops it when there is not', () => {
    expect(made({ halfOnSuccess: false })).toMatchObject({ value: { halfOnSuccess: false } });
    expect(made({ damage: '', halfOnSuccess: true })).toMatchObject({
      value: { halfOnSuccess: false },
    });
  });

  test('asks for the ability first', () => {
    expect(made({ abilityId: '', dc: 'x' })).toStrictEqual({
      ok: false,
      message: 'Elige la característica de la salvación.',
    });
  });

  test('takes a difficulty from 0 to 100 and a whole number', () => {
    expect(made({ dc: '0' }).ok).toBe(true);
    expect(made({ dc: '100' }).ok).toBe(true);
    for (const dc of ['-1', '101', '', 'a', '1.5', 'a1', '1a']) {
      expect(made({ dc })).toStrictEqual({
        ok: false,
        message: 'La CD es un número entero, de 0 a 100.',
      });
    }
  });

  test('takes damage as an attack does, and then asks for its type', () => {
    expect(made({ damage: '2d6>3' })).toStrictEqual({
      ok: false,
      message: 'El daño son dados como 2d6+3, o un número.',
    });
    expect(made({ damageTypeId: '' })).toStrictEqual({
      ok: false,
      message: 'Elige el tipo de daño.',
    });
  });
});

describe('the acts that the menu asks for', () => {
  test('say who, with what and what it spends', () => {
    expect(attackAct('t1', { entry: 'Cimitarra' }, 'bonus')).toStrictEqual({
      kind: 'attack',
      targetId: 't1',
      source: { entry: 'Cimitarra' },
      economy: 'bonus',
    });
    expect(saveAct(['a', 'b'], { entry: 'Aliento' }, 'action')).toStrictEqual({
      kind: 'save',
      targetIds: ['a', 'b'],
      source: { entry: 'Aliento' },
      economy: 'action',
    });
  });

  test('carry the area of a saving throw only when it has one', () => {
    const area = { shape: 'cone' as const, x: 1, y: 2, feet: 15, aim: { x: 4, y: 2 } };
    expect(saveAct(['a'], { entry: 'Aliento' }, 'action', area)).toStrictEqual({
      kind: 'save',
      targetIds: ['a'],
      source: { entry: 'Aliento' },
      economy: 'action',
      area,
    });
    expect(Object.keys(saveAct(['a'], { entry: 'Aliento' }, 'action', null))).not.toContain('area');
  });
});

describe('what is said of a saving throw', () => {
  const names = { save: 'Aliento', targets: { a: 'Aldara', b: 'Goblin' } };
  const one = {
    tokenId: 'a',
    total: 15,
    natural: 11,
    outcome: 'success',
    damage: 3,
    fell: null,
  } as const;

  test('is each creature, how it went, the damage and what became of it', () => {
    expect(
      saveResultText(
        [one, { tokenId: 'b', total: 8, natural: 5, outcome: 'failure', damage: 7, fell: 'dead' }],
        names,
      ),
    ).toBe('Aliento. Aldara: 15, la supera, 3 de daño. Goblin: 8, falla, 7 de daño, muere.');
  });

  test('leaves out the total that was not rolled, the damage that was none, and the fall that was not', () => {
    expect(
      saveResultText(
        [
          {
            tokenId: 'b',
            total: null,
            natural: null,
            outcome: 'failure',
            damage: null,
            fell: null,
          },
        ],
        names,
      ),
    ).toBe('Aliento. Goblin: falla.');
    expect(saveResultText([{ ...one, fell: 'down', damage: null }], names)).toBe(
      'Aliento. Aldara: 15, la supera, cae.',
    );
    expect(saveResultText([{ ...one, fell: 'dying' }], names)).toContain('queda inconsciente');
  });

  test('names a creature it has no name for by its id', () => {
    expect(saveResultText([{ ...one, tokenId: 'z' }], names)).toContain('z: 15');
  });

  test('says it is done, with the result in the chat, when the server told none', () => {
    expect(saveResultText([], names)).toBe('Aliento: hecho. El resultado está en el chat.');
  });
});

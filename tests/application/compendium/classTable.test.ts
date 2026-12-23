import { expect, test } from 'vitest';
import { buildClassTable } from '../../../src/application/compendium/classTable';
import type { CharacterClass } from '../../../src/domain/rules/RuleProfile';
import { barbarian, classBook, warlock, wizard } from '../../fakes/compendiumData';

const bonuses = classBook.proficiencyBonusByLevel;

test('a martial class has its resources and no spell columns', () => {
  const table = buildClassTable(barbarian, bonuses);
  expect(table.columns.map((column) => column.name)).toEqual([
    'Nivel',
    'Bonif. competencia',
    'Rasgos',
    'N.º de furias',
    'Daño por furia',
    'Maestría con armas',
  ]);
  expect(table.rows).toHaveLength(20);
  const [first, , , , fifth] = table.rows;
  expect(first?.level).toBe(1);
  expect(first?.cells).toEqual([
    { columnId: 'level', value: '1' },
    { columnId: 'proficiency', value: '+2' },
    { columnId: 'features', value: 'Furia' },
    { columnId: 'rages', value: '2' },
    { columnId: 'rage-damage', value: '+2' },
    { columnId: 'mastery', value: '2' },
  ]);
  expect(fifth?.cells.map((cell) => cell.value)).toEqual(['5', '+3', '—', '2', '+2', '3']);
});

test('a caster adds cantrips, prepared spells and a column per slot level in use', () => {
  const table = buildClassTable(wizard, bonuses);
  expect(table.columns.map((column) => column.name).slice(3)).toEqual([
    'Trucos',
    'Conjuros preparados',
    'Nv. 1',
    'Nv. 2',
  ]);
  const [first, second, third] = table.rows;
  expect(first?.cells.map((cell) => cell.value)).toEqual([
    '1',
    '+2',
    'Lanzamiento de conjuros, Recuperación arcana',
    '3',
    '4',
    '2',
    '—',
  ]);
  expect(second?.cells.at(2)?.value).toBe('Recuperación arcana');
  expect(third?.cells.at(-1)?.value).toBe('2');
  expect(third?.cells.map((cell) => cell.columnId).at(-1)).toBe('slot-2');
});

test('pact magic shows the slots and their level, not nine columns', () => {
  const table = buildClassTable(warlock, bonuses);
  expect(table.columns.map((column) => column.name).slice(3)).toEqual([
    'Conjuros preparados',
    'Espacios de conjuro',
    'Nivel de espacio',
  ]);
  const [first, second] = table.rows;
  expect(first?.cells.slice(3).map((cell) => cell.value)).toEqual(['2', '1', '1']);
  expect(second?.cells.slice(3).map((cell) => cell.value)).toEqual(['3', '2', '2']);
});

test('resources print by unit', () => {
  const withUnits: CharacterClass = {
    ...barbarian,
    progression: [
      { id: 'die', name: 'Dado', unit: 'die', values: Array.from({ length: 20 }, () => 8) },
      { id: 'dice', name: 'Dados', unit: 'd6', values: Array.from({ length: 20 }, () => 3) },
      {
        id: 'move',
        name: 'Mov.',
        unit: 'metres',
        values: Array.from({ length: 20 }, (_, i) => (i === 0 ? 0 : 4.5)),
      },
      { id: 'uses', name: 'Usos', unit: 'count', values: Array.from({ length: 20 }, () => 1500) },
    ],
  };
  const [first, second] = buildClassTable(withUnits, bonuses).rows;
  expect(first?.cells.slice(3, 7).map((cell) => cell.value)).toEqual(['d8', '3d6', '—', '1500']);
  expect(second?.cells.at(5)?.value).toBe('4,5 m');
});

test('a gap in the data is not hidden', () => {
  expect(() =>
    buildClassTable(
      { ...barbarian, progression: [{ id: 'x', name: 'X', unit: 'count', values: [1] }] },
      bonuses,
    ),
  ).toThrow(RangeError);
});

test('the columns of every kind of class have their ids', () => {
  const ids = (characterClass: CharacterClass) =>
    buildClassTable(characterClass, bonuses).columns.map((column) => column.id);
  expect(ids(wizard)).toEqual([
    'level',
    'proficiency',
    'features',
    'cantrips',
    'prepared',
    'slot-1',
    'slot-2',
  ]);
  expect(ids(warlock)).toEqual([
    'level',
    'proficiency',
    'features',
    'prepared',
    'slots',
    'slot-level',
  ]);
  expect(ids(barbarian)).toEqual([
    'level',
    'proficiency',
    'features',
    'rages',
    'rage-damage',
    'mastery',
  ]);
});

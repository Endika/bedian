import { expect, test } from 'vitest';
import { abilityName } from '../../../src/domain/mechanics/abilityNames';

test('an ability has its name, and what is no ability stays as it is', () => {
  expect(['str', 'dex', 'con', 'int', 'wis', 'cha'].map(abilityName)).toStrictEqual([
    'Fuerza',
    'Destreza',
    'Constitución',
    'Inteligencia',
    'Sabiduría',
    'Carisma',
  ]);
  expect(abilityName('luck')).toBe('luck');
  expect(abilityName('toString')).toBe('toString');
});

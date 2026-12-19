import { expect, test } from 'vitest';
import {
  armorClassText,
  equipmentName,
  findEquipment,
  packLines,
  weaponDamageText,
  weaponRangeText,
  weaponTerms,
} from '../../../src/application/compendium/equipment';
import { equipmentBook } from '../../fakes/compendiumData';

const armor = (id: string) => {
  const found = equipmentBook.armors.find((candidate) => candidate.id === id);
  if (!found) throw new Error(id);
  return found;
};
const weapon = (id: string) => {
  const found = equipmentBook.weapons.find((candidate) => candidate.id === id);
  if (!found) throw new Error(id);
  return found;
};

test('finds an item in any of the four collections', () => {
  expect(findEquipment(equipmentBook, 'warhammer')?.kind).toBe('weapon');
  expect(findEquipment(equipmentBook, 'shield')?.kind).toBe('armor');
  expect(findEquipment(equipmentBook, 'rope')?.kind).toBe('gear');
  expect(findEquipment(equipmentBook, 'basic-poison')?.kind).toBe('poison');
  expect(findEquipment(equipmentBook, 'warhammer')?.item.name).toBe('Martillo de guerra');
  expect(findEquipment(equipmentBook, 'nothing')).toBeUndefined();
});

test('armor class text', () => {
  expect(armorClassText(armor('shield'))).toBe('+2');
  expect(armorClassText(armor('chain-mail'))).toBe('16');
  expect(armorClassText(armor('breastplate'))).toBe('14 + mod. de Destreza (máx. +2)');
  expect(armorClassText(armor('leather-armor'))).toBe('11 + mod. de Destreza');
});

test('weapon damage and range text', () => {
  expect(weaponDamageText(weapon('warhammer'), equipmentBook.damageTypes)).toBe(
    '1d8 cortante, o 1d10 a dos manos',
  );
  expect(weaponDamageText(weapon('shortbow'), equipmentBook.damageTypes)).toBe('1d6 cortante');
  expect(weaponRangeText({ normal: 24, long: 96 })).toBe('24 m / 96 m');
  expect(weaponRangeText({ normal: 6, long: null })).toBe('6 m');
});

test('weapon terms give the known properties and the mastery', () => {
  expect(weaponTerms(weapon('warhammer'), equipmentBook)).toEqual([
    { id: 'versatile', name: 'Versátil', description: 'Se usa a una o dos manos.', mastery: false },
    { id: 'push', name: 'Empujar', description: 'Empuja al objetivo 3 m.', mastery: true },
  ]);
  expect(weaponTerms(weapon('shortbow'), equipmentBook).map((term) => term.id)).toEqual([
    'ammunition',
  ]);
});

test('an item name falls back to its id', () => {
  expect(equipmentName(equipmentBook, 'rope')).toBe('Cuerda');
  expect(equipmentName(equipmentBook, 'basic-poison')).toBe('Veneno básico');
  expect(equipmentName(equipmentBook, 'nothing')).toBe('nothing');
});

test('a pack lists what it holds with the names of the compendium', () => {
  const rope = equipmentBook.items.find(({ id }) => id === 'rope');
  const arrows = equipmentBook.items.find(({ id }) => id === 'arrows');
  if (!rope || !arrows) throw new Error('fixture');
  expect(packLines(equipmentBook, rope)).toStrictEqual([
    { id: 'arrows', name: 'Flechas', quantity: 20 },
    { id: 'lost', name: 'lost', quantity: 1 },
  ]);
  expect(packLines(equipmentBook, arrows)).toStrictEqual([]);
});

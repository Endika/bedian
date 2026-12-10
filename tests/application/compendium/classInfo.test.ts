import { expect, test } from 'vitest';
import {
  packageTexts,
  referenceName,
  toolProficiencyText,
  weaponProficiencyText,
} from '../../../src/application/compendium/classInfo';
import { backgrounds, equipmentBook, wizard } from '../../fakes/compendiumData';

test('weapon proficiencies join categories and named weapons', () => {
  const text = (categories: ('simple' | 'martial')[], weaponIds: string[]) =>
    weaponProficiencyText({ categories, weaponIds }, equipmentBook);
  expect(text(['simple', 'martial'], [])).toBe('sencillas y marciales');
  expect(text(['martial'], [])).toBe('marciales');
  expect(text(['simple'], ['warhammer', 'shortbow'])).toBe(
    'sencillas, además de Martillo de guerra, Arco corto',
  );
  expect(text([], ['warhammer'])).toBe('Martillo de guerra');
  expect(text([], [])).toBe('Ninguna');
});

test('a tool reference is an item or a category', () => {
  expect(referenceName({ itemId: 'rope' }, equipmentBook)).toBe('Cuerda');
  expect(referenceName({ categoryId: 'tools' }, equipmentBook)).toBe('Herramientas');
});

test('tool proficiencies list what is granted and what is chosen', () => {
  expect(toolProficiencyText(wizard.toolProficiencies, equipmentBook)).toBe(
    'Cuerda; elige 1 entre Herramientas o Flechas',
  );
  expect(toolProficiencyText({ granted: [{ itemId: 'rope' }], choices: [] }, equipmentBook)).toBe(
    'Cuerda',
  );
  expect(
    toolProficiencyText(
      { granted: [], choices: [{ count: 2, from: [{ itemId: 'rope' }] }] },
      equipmentBook,
    ),
  ).toBe('elige 2 entre Cuerda');
  expect(toolProficiencyText({ granted: [], choices: [] }, equipmentBook)).toBe('Ninguna');
});

test('starting equipment is lettered, with quantities, notes and money', () => {
  expect(packageTexts(wizard.startingEquipment, equipmentBook)).toEqual([
    {
      letter: 'A',
      text: 'Cuerda ×2, Flechas de oraciones, Herramientas, herramienta elegida, 5 po',
    },
    { letter: 'B', text: '50 po' },
  ]);
  const [acolyte] = backgrounds;
  expect(packageTexts(acolyte?.equipment ?? [], equipmentBook)[0]?.text).toBe(
    'Cuerda ×2, Flechas de oraciones, 8 po',
  );
  expect(
    packageTexts(
      [{ id: 'c', items: [{ itemId: 'rope', quantity: 1 }], money: null }],
      equipmentBook,
    ),
  ).toEqual([{ letter: 'C', text: 'Cuerda' }]);
});

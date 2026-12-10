import { expect, test } from 'vitest';
import { createSpellLinker, listsSpells } from '../../../src/application/compendium/spellLinks';

const link = createSpellLinker([
  { id: 'detect-magic', name: 'Detectar magia' },
  { id: 'fireball', name: 'Bola de fuego' },
  { id: 'command', name: 'Orden imperiosa' },
]);

test('a line without a list stays as it is', () => {
  expect(link('El dragón lanza uno de los siguientes conjuros:')).toEqual([
    { text: 'El dragón lanza uno de los siguientes conjuros:' },
  ]);
});

test('the spells of a list link, ignoring accents and case', () => {
  expect(link('A voluntad: detectar magia, BOLA DE FUEGO')).toEqual([
    { text: 'A voluntad: ' },
    { text: 'detectar magia', spellId: 'detect-magic' },
    { text: '' },
    { text: ', ' },
    { text: 'BOLA DE FUEGO', spellId: 'fireball' },
    { text: '' },
  ]);
});

test('a note in parentheses stays after the link', () => {
  expect(link('1/día: orden imperiosa (versión de nivel 2)')).toEqual([
    { text: '1/día: ' },
    { text: 'orden imperiosa', spellId: 'command' },
    { text: ' (versión de nivel 2)' },
  ]);
});

test('a name that is no spell stays plain', () => {
  expect(link('A voluntad: luz, detectar magia')).toEqual([
    { text: 'A voluntad: ' },
    { text: 'luz' },
    { text: ', ' },
    { text: 'detectar magia', spellId: 'detect-magic' },
    { text: '' },
  ]);
});

test('only the spellcasting entry lists spells', () => {
  expect(listsSpells('Lanzamiento de conjuros')).toBe(true);
  expect(listsSpells('Lanzamiento de rocas')).toBe(false);
  expect(listsSpells('Lanzamiento de conjuros innato')).toBe(false);
});

test('a colon at the very start still opens the list', () => {
  expect(link(': bola de fuego')).toEqual([
    { text: ': ' },
    { text: 'bola de fuego', spellId: 'fireball' },
    { text: '' },
  ]);
});

test('an entry that is only a parenthesis names no spell', () => {
  expect(link('A voluntad:  (x)')).toEqual([{ text: 'A voluntad: ' }, { text: ' (x)' }]);
  expect(link('A voluntad: (x)')).toEqual([{ text: 'A voluntad: ' }, { text: '(x)' }]);
});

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

import { expect, test } from 'vitest';
import { parseText } from '../../../src/application/compendium/richText';

test('every line is a paragraph', () => {
  expect(parseText('Uno.\nDos.')).toEqual([
    { kind: 'paragraph', text: 'Uno.' },
    { kind: 'paragraph', text: 'Dos.' },
  ]);
});

test('consecutive bullets form one list, and a paragraph ends it', () => {
  expect(parseText('Elige:\n• A\n• B\nFin.\n• C')).toEqual([
    { kind: 'paragraph', text: 'Elige:' },
    { kind: 'list', items: ['A', 'B'] },
    { kind: 'paragraph', text: 'Fin.' },
    { kind: 'list', items: ['C'] },
  ]);
});

test('a line in parentheses is the caption of a table', () => {
  expect(parseText('(1d6: Efecto)\n1: Nada.')).toEqual([
    { kind: 'caption', text: '1d6: Efecto' },
    { kind: 'paragraph', text: '1: Nada.' },
  ]);
  expect(parseText('(solo empieza')).toEqual([{ kind: 'paragraph', text: '(solo empieza' }]);
  expect(parseText('solo acaba)')).toEqual([{ kind: 'paragraph', text: 'solo acaba)' }]);
});

test('blank lines are skipped and a bullet needs its space', () => {
  expect(parseText('')).toEqual([]);
  expect(parseText('A\n\n  \nB')).toHaveLength(2);
  expect(parseText('•Sin espacio')).toEqual([{ kind: 'paragraph', text: '•Sin espacio' }]);
});

test('a lone bullet opens a list', () => {
  expect(parseText('• A')).toEqual([{ kind: 'list', items: ['A'] }]);
});

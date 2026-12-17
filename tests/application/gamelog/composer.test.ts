import { describe, expect, test } from 'vitest';
import {
  boxTitle,
  COMPOSER_MODES,
  isWriting,
  MODE_TEXTS,
  PLACEHOLDERS,
} from '../../../src/application/gamelog/composer';

describe('the modes of the composer', () => {
  test('are the three kinds of message and then the roll, in that order', () => {
    expect(COMPOSER_MODES).toStrictEqual(['action', 'speech', 'ooc', 'roll']);
  });

  test('each has a short label and a full name', () => {
    expect(MODE_TEXTS).toStrictEqual({
      action: { label: 'Hace', name: 'Mi personaje hace…' },
      speech: { label: 'Dice', name: 'Mi personaje dice…' },
      ooc: { label: 'Fuera de personaje', name: 'Comentario fuera de personaje' },
      roll: { label: 'Tirada', name: 'Hacer una tirada de dados' },
    });
  });

  test('each kind of message tells what the empty box is for', () => {
    expect(PLACEHOLDERS).toStrictEqual({
      action: 'Qué hace tu personaje…',
      speech: 'Qué dice tu personaje…',
      ooc: 'Lo fuera de personaje no cuenta como acción',
    });
  });

  test('the title of the box adds how to send', () => {
    expect(boxTitle('speech')).toBe(
      'Qué dice tu personaje… (Intro envía; Mayús + Intro añade una línea)',
    );
    expect(boxTitle('ooc')).toBe(
      'Lo fuera de personaje no cuenta como acción (Intro envía; Mayús + Intro añade una línea)',
    );
  });

  test('write a message in every mode but the roll', () => {
    expect(COMPOSER_MODES.map(isWriting)).toStrictEqual([true, true, true, false]);
  });
});

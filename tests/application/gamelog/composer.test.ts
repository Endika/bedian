import { describe, expect, test } from 'vitest';
import {
  boxTitle,
  COMPOSER_MODES,
  isWriting,
  MODE_TEXTS,
  placeholderOf,
} from '../../../src/application/gamelog/composer';
import { MESSAGE_STYLES } from '../../../src/domain/gamelog/message';

describe('the modes of the composer', () => {
  test('are the three kinds of message and then the roll, in that order', () => {
    expect(COMPOSER_MODES).toStrictEqual(['action', 'speech', 'ooc', 'roll']);
  });

  test('each has a short label and a full name', () => {
    expect(MODE_TEXTS).toStrictEqual({
      action: { label: 'Hace', name: 'Mi personaje hace…' },
      speech: { label: 'Dice', name: 'Mi personaje dice…' },
      ooc: { label: 'Aparte', name: 'Comentario fuera de personaje' },
      roll: { label: 'Tirar', name: 'Hacer una tirada de dados' },
    });
  });

  test('each kind of message tells what the empty box is for', () => {
    const hints = (directing: boolean) =>
      MESSAGE_STYLES.map((style) => placeholderOf(style, directing));
    expect(hints(false)).toStrictEqual([
      'Qué hace tu personaje…',
      'Qué dice tu personaje…',
      'Lo fuera de personaje no cuenta como acción',
    ]);
    expect(hints(true)).toStrictEqual([
      'Qué ocurre en la escena…',
      'Qué le dices al grupo…',
      'Lo fuera de personaje no cuenta como acción',
    ]);
  });

  test('the title of the box adds how to send', () => {
    expect(boxTitle('speech', true)).toBe(
      'Qué le dices al grupo… (Intro envía; Mayús + Intro añade una línea)',
    );
    expect(boxTitle('ooc', false)).toBe(
      'Lo fuera de personaje no cuenta como acción (Intro envía; Mayús + Intro añade una línea)',
    );
  });

  test('write a message in every mode but the roll', () => {
    expect(COMPOSER_MODES.map(isWriting)).toStrictEqual([true, true, true, false]);
  });
});

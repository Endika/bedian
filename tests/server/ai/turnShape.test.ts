import { describe, expect, test } from 'vitest';
import type { NarrationBlock } from '../../../src/server/ai/gmPorts';
import { repeats, shapeBlocks } from '../../../src/server/ai/turnShape';

const say = (text: string): NarrationBlock => ({ kind: 'narration', text });
const speak = (text: string, speakerId = 'npc'): NarrationBlock => ({
  kind: 'speech',
  speakerId,
  text,
});

const GALLERY =
  'El pasaje desemboca en una galería larga y estrecha con doce hornacinas talladas, cada una con su vela.';

describe('what counts as saying it again', () => {
  test('the same words in another order and accents are the same thing', () => {
    expect(
      repeats(
        'Doce hornacinas talladas, cada una con su vela, en la galería larga y estrecha.',
        GALLERY,
      ),
    ).toBe(true);
  });

  test('accents do not tell the words apart, even when every word has one', () => {
    expect(
      repeats('galeria camara musica pajaro lampara', 'galería cámara música pájaro lámpara'),
    ).toBe(true);
  });

  test('case and accents do not tell the words apart', () => {
    expect(
      repeats(
        'Galeria larga estrecha hornacinas talladas',
        'GALERÍA LARGA ESTRECHA HORNACINAS TALLADAS',
      ),
    ).toBe(true);
  });

  test('seven words of ten shared is a repeat and six is not', () => {
    const ten = 'alfa beta gama delta sigma omega kappa theta zeta lambda';
    expect(repeats('alfa beta gama delta sigma omega kappa rojo azul verde', ten)).toBe(true);
    expect(repeats('alfa beta gama delta sigma omega rojo azul verde negro', ten)).toBe(false);
  });

  test('a text that is mostly new is not a repeat', () => {
    expect(
      repeats(
        'Una corriente fría apaga dos velas y algo se mueve tras la puerta de hierro.',
        GALLERY,
      ),
    ).toBe(false);
  });

  test('a shorter text inside a longer one is a repeat, at exactly the threshold', () => {
    expect(repeats('galería larga estrecha hornacinas talladas', GALLERY)).toBe(true);
    expect(repeats('galería larga estrecha hornacinas nuevas', GALLERY)).toBe(true);
    expect(repeats('galería larga hornacinas nuevas extrañas', GALLERY)).toBe(false);
  });

  test('a short line is never judged, even equal to the other', () => {
    expect(repeats('¿Qué haces ahora?', '¿Qué haces ahora?')).toBe(false);
    expect(repeats('uno dos tres cuatro', 'uno dos tres cuatro')).toBe(false);
  });

  test('the shortest line that is judged has five words of four letters', () => {
    expect(repeats('alfa beta gama delta sigma', 'alfa beta gama delta sigma')).toBe(true);
  });
});

describe('what a game master turn keeps', () => {
  test('one narration block, the last, and every speech block in its place', () => {
    const shaped = shapeBlocks(
      'gm',
      [say('Primera.'), speak('Alto.'), say('Segunda.'), speak('Quietos.')],
      [],
    );
    expect(shaped).toStrictEqual({
      blocks: [speak('Alto.'), say('Segunda.'), speak('Quietos.')],
      repeated: 0,
      surplus: 1,
    });
  });

  test('a block that repeats an earlier block of the turn is dropped, not the first one', () => {
    const shaped = shapeBlocks(
      'gm',
      [
        say(GALLERY),
        say('Doce hornacinas talladas, cada una con su vela, en la galería larga y estrecha.'),
      ],
      [],
    );
    expect(shaped).toStrictEqual({ blocks: [say(GALLERY)], repeated: 1, surplus: 0 });
  });

  test('a block that repeats a line the table read lately is dropped', () => {
    const shaped = shapeBlocks('gm', [say(GALLERY), say('¿Qué hacéis?')], [GALLERY]);
    expect(shaped).toStrictEqual({ blocks: [say('¿Qué hacéis?')], repeated: 1, surplus: 0 });
  });

  test('a speech block is not judged and does not count as narration', () => {
    const shaped = shapeBlocks('gm', [speak(GALLERY), speak(GALLERY)], [GALLERY]);
    expect(shaped).toStrictEqual({
      blocks: [speak(GALLERY), speak(GALLERY)],
      repeated: 0,
      surplus: 0,
    });
  });

  test('no blocks, nothing dropped', () => {
    expect(shapeBlocks('gm', [], [])).toStrictEqual({ blocks: [], repeated: 0, surplus: 0 });
  });
});

describe('what a companion turn keeps', () => {
  test('its last speech and nothing else', () => {
    const shaped = shapeBlocks(
      'companion',
      [speak('Uno.', 'a'), say('Suspira.'), speak('Dos.', 'a')],
      [],
    );
    expect(shaped).toStrictEqual({ blocks: [speak('Dos.', 'a')], repeated: 0, surplus: 2 });
  });

  test('its last narration when it says nothing', () => {
    const shaped = shapeBlocks('companion', [say('Mira.'), say('Se agacha.')], []);
    expect(shaped).toStrictEqual({ blocks: [say('Se agacha.')], repeated: 0, surplus: 1 });
  });

  test('a repeat is dropped first, so what is left is kept', () => {
    const shaped = shapeBlocks('companion', [say(GALLERY)], [GALLERY]);
    expect(shaped).toStrictEqual({ blocks: [], repeated: 1, surplus: 0 });
  });

  test('passes with no blocks', () => {
    expect(shapeBlocks('companion', [], [])).toStrictEqual({ blocks: [], repeated: 0, surplus: 0 });
  });
});

import { describe, expect, test } from 'vitest';
import type { NarrationBlock } from '../../../src/server/ai/gmPorts';
import { repeats, shapeBlocks, supersede } from '../../../src/server/ai/turnShape';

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

  test('seven words of ten shared is a repeat and six is not', () => {
    const ten = 'alfa beta gama delta sigma omega kappa theta zeta lambda';
    expect(repeats('alfa beta gama delta sigma omega kappa rojo azul verde', ten)).toBe(true);
    expect(repeats('alfa beta gama delta sigma omega rojo azul verde negro', ten)).toBe(false);
  });

  test('a shorter text inside a longer one is a repeat, at exactly the threshold', () => {
    expect(repeats('galería larga estrecha hornacinas talladas', GALLERY)).toBe(true);
    expect(repeats('galería larga estrecha hornacinas nuevas', GALLERY)).toBe(true);
    expect(repeats('galería larga hornacinas nuevas extrañas', GALLERY)).toBe(false);
  });

  test('the answer to what a player does is new, though it takes up every word of theirs', () => {
    const player = 'Bajamos por la losa a la cripta, al osario, con una vela encendida cada uno.';
    const answer =
      'Odila os entrega una vela encendida a cada uno y os guía en silencio hasta la losa y la escalera que baja a la cripta. Abajo os recibe el osario, una sala baja y abovedada con nichos en las paredes y candelabros de hierro vacíos.';
    expect(repeats(answer, player)).toBe(false);
    expect(repeats(player, `${player} ${answer}`)).toBe(true);
  });

  test('a short line is never judged, even equal to the other', () => {
    expect(repeats('¿Qué haces ahora?', '¿Qué haces ahora?')).toBe(false);
    expect(repeats('uno dos tres cuatro', 'uno dos tres cuatro')).toBe(false);
  });
});

describe('what a game master turn keeps', () => {
  test('every block, in its place', () => {
    const shaped = shapeBlocks(
      'gm',
      [say('Primera.'), speak('Alto.'), say('Segunda.'), speak('Quietos.')],
      [],
    );
    expect(shaped).toStrictEqual({
      blocks: [say('Primera.'), speak('Alto.'), say('Segunda.'), speak('Quietos.')],
      repeated: 0,
      surplus: 0,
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

  test('a speech block is not judged and does not count as narration', () => {
    const shaped = shapeBlocks('gm', [speak(GALLERY), speak(GALLERY)], [GALLERY]);
    expect(shaped).toStrictEqual({
      blocks: [speak(GALLERY), speak(GALLERY)],
      repeated: 0,
      surplus: 0,
    });
  });
});

describe('one more answer in a turn', () => {
  test('is the only one where the creatures that speak in it are heard', () => {
    expect(
      supersede(
        [
          speak('Arriba solo hay ruedas.', 'maelis'),
          say('Suena un golpe.'),
          speak('¡Alto!', 'guard'),
        ],
        [speak('Son ruedas gastadas.', 'maelis'), speak('Váyanse.', 'maelis'), say('Sonríe.')],
        [],
      ),
    ).toStrictEqual([
      speak('¡Alto!', 'guard'),
      speak('Son ruedas gastadas.', 'maelis'),
      speak('Váyanse.', 'maelis'),
      say('Sonríe.'),
    ]);
  });
});

describe('what one more answer narrates', () => {
  const before = [say('Suena un golpe.'), speak('¡Alto!', 'guard')];

  test('takes the place of what was narrated before, all of it', () => {
    const answer = [say('La puerta cede.'), say('¿Qué hacéis?')];
    expect(supersede(before, answer, [GALLERY])).toStrictEqual([
      speak('¡Alto!', 'guard'),
      ...answer,
    ]);
  });

  test('takes nobody’s place when it only speaks, or says again what the table read', () => {
    const speech = [speak(GALLERY, 'maelis')];
    expect(supersede(before, speech, [])).toStrictEqual([...before, ...speech]);
    const again = [say(GALLERY)];
    expect(supersede(before, again, ['Otra cosa.', GALLERY])).toStrictEqual([...before, ...again]);
  });
});

describe('what a companion turn keeps', () => {
  test('nothing when it sends nothing', () => {
    expect(shapeBlocks('companion', [], [])).toStrictEqual({ blocks: [], repeated: 0, surplus: 0 });
  });

  test('its last speech and nothing else', () => {
    const shaped = shapeBlocks(
      'companion',
      [speak('Uno.', 'a'), say('Suspira.'), speak('Dos.', 'a'), say('Calla.')],
      [],
    );
    expect(shaped).toStrictEqual({ blocks: [speak('Dos.', 'a')], repeated: 0, surplus: 3 });
  });

  test('its last narration when it says nothing', () => {
    const shaped = shapeBlocks('companion', [say('Mira.'), say('Duda.'), say('Se agacha.')], []);
    expect(shaped).toStrictEqual({ blocks: [say('Se agacha.')], repeated: 0, surplus: 2 });
  });
});

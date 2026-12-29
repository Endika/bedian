import { describe, expect, test } from 'vitest';
import {
  castsFromAside,
  saidToMove,
  saysDisengage,
  saysTwoWalks,
} from '../../../src/server/ai/saidToMove';

describe('whether a player said that their character moves', () => {
  test.each([
    ['Me acerco a Grik y le ataco.', 'Me acerco a Grik'],
    ['Doy un paso atrás y lanzo fuego.', 'doy un paso atrás'],
    ['Doy un paso atrás y lanzo fuego.', '¡Doy  un paso, atras!'],
    ['Corro hasta la esquina.', 'Corro hasta la esquina.'],
    ['Quiero que Ilan se aleje de aquí.', 'Ilan se aleje'],
    ['Voy hacia la puerta.', 'Voy hacia la puerta'],
    ['Me muevo 3 metros.', 'muevo 3'],
  ])('«%s» does, quoted as «%s»', (wrote, quoted) => {
    expect(saidToMove(quoted, wrote)).toBe(true);
  });

  test.each([
    ['Ataco a Grik con el bastón.', 'Ataco a Grik con el bastón'],
    ['Le doy un bastonazo a Grik.', 'Le doy un bastonazo'],
    ['Voy a atacar a Grik.', 'Voy a atacar a Grik'],
    ['Lanzo fuego hacia Snag.', 'hacia Snag'],
    ['Golpeo el remover.', 'remover'],
  ])('«%s» does not, though the model quotes it', (wrote, quoted) => {
    expect(saidToMove(quoted, wrote)).toBe(false);
  });

  test.each([
    ['nothing', ''],
    ['only signs', '...'],
    ['words of its own', 'me alejo'],
    ['half a word', 'me acerc'],
    ['the end of a word', 'e acerco'],
  ])('nor when it quotes %s', (_, quoted) => {
    expect(saidToMove(quoted, 'Me acerco a Grik.')).toBe(false);
  });

  test.each([
    'Sí',
    'si.',
    '  Vale',
    'OK, dale',
    'okay',
    'Claro !',
    'adelante',
    'hazlo',
    'venga',
    'dale',
    'De acuerdo',
  ])('the yes of «%s» does', (wrote) => {
    expect(saidToMove(wrote, wrote)).toBe(true);
  });

  test.each(['Si puedo, le ataco', 'Le digo que sí', 'Simple', 'No'])(
    'there is no yes in «%s»',
    (wrote) => {
      expect(saidToMove(wrote, wrote)).toBe(false);
    },
  );
});

describe('whether a player steps aside to cast', () => {
  test.each([
    'Vale, me aparto y lo lanzo.',
    'Doy un paso atrás y lanzo fuego.',
    'Retrocedo y uso el conjuro.',
    'Me retiro. ¡Hechizo!',
    'Lanzo fuego y me alejo.',
    'Aparto a Drako y lanzo fuego.',
  ])('«%s» does', (wrote) => {
    expect(castsFromAside(wrote)).toBe(true);
  });

  test.each(['Me aparto.', 'Lanzo fuego.', 'Me acerco y lanzo fuego.', 'Balanza desapartada', ''])(
    '«%s» does not',
    (wrote) => {
      expect(castsFromAside(wrote)).toBe(false);
    },
  );
});

test.each([
  ['Me destrabo y me alejo de Snag.', true],
  ['Uso Destrabarse.', true],
  ['Me alejo de Snag.', false],
  ['Lo dejo todo entredestrabado.', false],
])('«%s» disengages: %s', (wrote, does) => {
  expect(saysDisengage(wrote)).toBe(does);
});

test.each([
  ['Me acerco a Snag y le ataco, luego corro hasta la puerta.', true],
  ['Corro a la mesa y salto.', true],
  ['Avanzo. Retrocedo.', true],
  ['Avanzo después retrocedo', true],
  ['Avanzo despues retrocedo', true],
  ['Avanzo entonces retrocedo', true],
  ['Avanzo e intento huir', true],
  ['Corro hasta la puerta y le ataco.', false],
  ['Corro corriendo hasta la puerta.', false],
  ['Vale, me acerco y le ataco.', false],
  ['Le ataco y le ataco.', false],
])('«%s» tells of two walks: %s', (wrote, does) => {
  expect(saysTwoWalks(wrote)).toBe(does);
});

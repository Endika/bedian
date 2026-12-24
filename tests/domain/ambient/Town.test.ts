import { describe, expect, test } from 'vitest';
import {
  castNames,
  isTownspersonId,
  MAX_PROFILE_LENGTH,
  MAX_ROLE_LENGTH,
  MAX_SAID_LENGTH,
  MAX_TOWNSFOLK,
  oneLine,
  parseTown,
  talksAmong,
  townspersonId,
  withoutPerson,
} from '../../../src/domain/ambient/Town';
import { MAREA, neighbour, ODO, personId, TOWN } from './townFixtures';

const crowd = (size: number) => Array.from({ length: size }, (_, index) => neighbour(index + 1));
const peopleOf = (person: object) =>
  parseTown({ people: [{ ...MAREA, ...person }], talks: [] })?.people[0];
const said = (n: number, text: string) => ({ who: personId(n), text });

describe('the id of somebody', () => {
  const uuid = '0a1b2c3d-0000-4000-8000-00000000000f';

  test('is made from a uuid and is the slug of a script', () => {
    expect(townspersonId(uuid)).toBe(`vecino-${uuid}`);
    expect(isTownspersonId(townspersonId(uuid))).toBe(true);
  });

  test.each([
    uuid,
    'guardia-de-ronda',
    `un-vecino-${uuid}`,
    `vecino-${uuid}-dos`,
    'vecino-1',
    7,
    [`vecino-${uuid}`],
  ])('is not %s', (value) => {
    expect(isTownspersonId(value)).toBe(false);
  });
});

test('a text goes in one line, without what cannot be seen and cut by whole letters', () => {
  expect(oneLine('  uno \n\t dos\u0007 ', 20)).toBe('uno dos');
  expect(oneLine('🐟🐟🐟', 2)).toBe('🐟🐟');
  expect(oneLine('uno dos', 4)).toBe('uno');
});

describe('reading the people of a place', () => {
  test('gives back what was stored', () => {
    expect(parseTown(structuredClone(TOWN))).toStrictEqual(TOWN);
  });

  test('leaves out what it does not know', () => {
    expect(peopleOf({ age: 40 })).toStrictEqual(MAREA);
  });

  test('cuts what is too long instead of refusing it', () => {
    const long = 'a'.repeat(1000);
    expect(
      peopleOf({ name: long, role: long, profile: long, lines: [long, ' ', 'b', 'c', 'd', 'e'] }),
    ).toStrictEqual({
      ...MAREA,
      name: 'a'.repeat(40),
      role: 'a'.repeat(MAX_ROLE_LENGTH),
      profile: 'a'.repeat(MAX_PROFILE_LENGTH),
      lines: ['a'.repeat(MAX_SAID_LENGTH), 'b', 'c', 'd'],
    });
  });

  test('takes as many people as there may be, and no more', () => {
    expect(parseTown({ people: crowd(MAX_TOWNSFOLK), talks: [] })?.people).toHaveLength(12);
    expect(parseTown({ people: crowd(MAX_TOWNSFOLK + 1), talks: [] })).toBeNull();
  });

  test.each([
    { id: 'guardia' },
    { name: '  ' },
    { portrait: '../secreto' },
    { portrait: 'Gente' },
    { portrait: 'gente-' },
    { portrait: 3 },
    { moves: 'fly' },
    { lines: 'hola' },
  ])('refuses somebody with %o', (wrong) => {
    expect(peopleOf(wrong)).toBeUndefined();
  });

  test('refuses the same person twice', () => {
    expect(parseTown({ people: [MAREA, MAREA], talks: [] })).toBeNull();
  });

  test('keeps only the talks among those who are there', () => {
    const talks = [[said(1, ' Hola. '), said(2, 'Buenas.')], [said(1, '¿Hay alguien?')]];
    expect(parseTown({ people: [MAREA, ODO], talks })?.talks).toStrictEqual([
      [said(1, 'Hola.'), said(2, 'Buenas.')],
    ]);
  });
});

describe('the talks among some people', () => {
  test('lose what others say and what says nothing, and go when nobody is left to answer', () => {
    expect(
      talksAmong(
        [MAREA, ODO],
        [
          [said(1, 'Uno'), said(3, 'Otro'), said(2, ''), said(2, 'Dos')],
          [said(1, 'Sola'), said(3, 'Otro')],
        ],
      ),
    ).toStrictEqual([[said(1, 'Uno'), said(2, 'Dos')]]);
  });

  test('are no longer than four lines nor more than eight', () => {
    const talk = Array.from({ length: 6 }, (_, index) => said(1, `Frase ${index}`));
    const talks = talksAmong([MAREA], Array(10).fill(talk));
    expect(talks).toHaveLength(8);
    expect(talks[0]).toStrictEqual(talk.slice(0, 4));
  });
});

test('who leaves takes the talks they were in', () => {
  expect(withoutPerson(TOWN, ODO.id)).toStrictEqual({ people: [MAREA], talks: [] });
});

test('the names of the people of the story are read in one line, without blanks and up to 40', () => {
  expect(castNames(['Brisa\nCalderón', '  ', 'a'.repeat(50)])).toStrictEqual([
    'Brisa Calderón',
    'a'.repeat(40),
  ]);
  expect(castNames(Array.from({ length: 41 }, (_, n) => `N${n}`))).toHaveLength(40);
  expect(() => castNames('Pip')).toThrow();
});

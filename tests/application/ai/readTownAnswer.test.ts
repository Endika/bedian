import { describe, expect, test } from 'vitest';
import { readTownAnswer } from '../../../src/application/ai/readTownAnswer';
import type { Townsperson } from '../../../src/domain/ambient/Town';
import { MAREA, neighbour, ODO, personId } from '../../domain/ambient/townFixtures';

const uuids = () => {
  let next = 10;
  return () => personId(next++).slice('vecino-'.length);
};
const read = (raw: unknown, people: readonly Townsperson[] = [], count = 12) =>
  readTownAnswer(raw, {
    people,
    count,
    portraits: new Set(['gente-nina', 'gente-pescador']),
    newId: uuids(),
  });
const written = (over: object = {}) => ({
  name: 'Tila',
  role: 'Panadera',
  portrait: 'gente-nina',
  profile: 'Madruga mucho.',
  moves: 'stay',
  lines: ['¡Pan caliente!'],
  ...over,
});
const peopleOf = (raw: unknown, people?: readonly Townsperson[], count?: number) => {
  const answer = read(raw, people, count);
  return answer.ok ? answer.town.people : answer;
};

describe('the people of an answer', () => {
  test('get an id of their own', () => {
    expect(read({ people: [written()], talks: [] })).toStrictEqual({
      ok: true,
      town: { people: [{ ...written(), id: personId(10) }], talks: [] },
    });
  });

  test('are read as far as they can be', () => {
    expect(
      peopleOf({
        people: [
          written({
            name: ` ${'T'.repeat(50)}`,
            role: 4,
            portrait: 'dragon',
            profile: 'p'.repeat(400),
            moves: 'fly',
            lines: ['a'.repeat(200), 7, ' ', 'dos', 'tres', 'cuatro', 'cinco'],
          }),
        ],
      }),
    ).toStrictEqual([
      {
        id: personId(10),
        name: 'T'.repeat(40),
        role: '',
        portrait: null,
        profile: 'p'.repeat(300),
        moves: 'stroll',
        lines: ['a'.repeat(120), 'dos', 'tres', 'cuatro'],
      },
    ]);
  });

  test('say nothing when their lines are not a list', () => {
    expect(
      peopleOf({ people: [written({ lines: 'Hola.' }), written({ name: 'Odo' })] }),
    ).toMatchObject([{ lines: [] }, { name: 'Odo' }]);
  });

  test('are left out with no name, and once when they are written twice', () => {
    expect(
      peopleOf({
        people: [
          'Tila',
          null,
          written({ name: '' }),
          written(),
          written({ name: 'TILA', role: 'Otra' }),
        ],
      }),
    ).toStrictEqual([{ ...written(), id: personId(10) }]);
  });

  test('are no more than asked for, nor than a place may have', () => {
    const many = Array.from({ length: 15 }, (_, index) => written({ name: `N${index}` }));
    expect(peopleOf({ people: many }, [], 3)).toHaveLength(3);
    expect(peopleOf({ people: many }, [], 99)).toHaveLength(12);
    expect(peopleOf({ people: many }, [MAREA], 3)).toHaveLength(3);
    expect(peopleOf({ people: many }, [MAREA, ODO], 1)).toHaveLength(2);
  });
});

describe('the people the game master wrote', () => {
  test('come back as they were, with what the answer says for them', () => {
    const answer = written({ name: 'marea', lines: ['Nuevo.'] });
    expect(peopleOf({ people: [written(), answer] }, [MAREA])).toStrictEqual([
      { ...MAREA, lines: ['Nuevo.'] },
      { ...written(), id: personId(10) },
    ]);
  });

  test('have filled in what was blank', () => {
    const blank = neighbour(3, { name: 'Tila', role: '', profile: '', lines: [] });
    expect(peopleOf({ people: [written()] }, [blank])).toStrictEqual([
      { ...written(), id: blank.id, moves: 'stroll' },
    ]);
  });

  test('keep what they said when the answer gives them nothing', () => {
    expect(peopleOf({ people: [written({ name: 'Odo', lines: [] })] }, [MAREA, ODO], 1)).toEqual([
      MAREA,
      { ...ODO, portrait: 'gente-nina' },
    ]);
  });
});

describe('the talks of an answer', () => {
  test('are among its people, by name', () => {
    const answer = read(
      {
        people: [written()],
        talks: [
          [
            { who: 'tila', text: ' ¿Quieres pan? ' },
            { who: 'Marea', text: 'Te lo cambio por trucha.' },
            { who: 'Nadie', text: 'Yo también.' },
            'silencio',
            null,
          ],
          'no es una charla',
          [
            { who: 'Tila', text: 5 },
            { who: 'Marea', text: 'Hola.' },
          ],
        ],
      },
      [MAREA],
    );
    expect(answer.ok && answer.town.talks).toStrictEqual([
      [
        { who: personId(10), text: '¿Quieres pan?' },
        { who: MAREA.id, text: 'Te lo cambio por trucha.' },
      ],
    ]);
  });
});

test.each([undefined, 'hola', {}, { people: 'nadie' }, { people: [written({ lines: [] })] }])(
  'with nobody who speaks there is no town (%o)',
  (raw) => {
    expect(read(raw)).toStrictEqual({
      ok: false,
      issues: [{ path: 'people', reason: 'must have people with a "name" and their "lines"' }],
    });
  },
);

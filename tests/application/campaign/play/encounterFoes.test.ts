import { describe, expect, test } from 'vitest';
import { foesToPlace } from '../../../../src/application/campaign/play/encounterFoes';
import type { MonsterIndexEntry } from '../../../../src/domain/rules/RuleProfile';

const monster = (id: string, name: string, sizes: string[] = ['medium']): MonsterIndexEntry => ({
  id,
  name,
  challengeRating: 1,
  type: 'undead',
  sizes,
  swarmSize: null,
});

const MONSTERS = [
  monster('gul', 'Gul'),
  monster('sombra', 'Sombra', ['small']),
  monster('ogro', 'Ogro', ['large']),
  monster('dragon', 'Dragón', ['huge or gargantuan']),
];

const tokens = (...ids: (string | null)[]) => ids.map((monsterId) => ({ monsterId }));

describe('what an encounter still needs on a board', () => {
  test('numbers the foes of a creature that comes more than once', () => {
    const { wanted, unknown } = foesToPlace([{ monsterId: 'gul', count: 2 }], [], MONSTERS);
    expect(wanted).toStrictEqual([
      { label: 'Gul 1', name: 'Gul', monsterId: 'gul', category: 'medium' },
      { label: 'Gul 2', name: 'Gul', monsterId: 'gul', category: 'medium' },
    ]);
    expect(unknown).toStrictEqual([]);
  });

  test('leaves a creature that comes once with its plain name, in its size', () => {
    const { wanted } = foesToPlace(
      [
        { monsterId: 'sombra', count: 1 },
        { monsterId: 'ogro', count: 1 },
      ],
      [],
      MONSTERS,
    );
    expect(wanted.map(({ label, category }) => `${label}:${category}`)).toStrictEqual([
      'Sombra:small',
      'Ogro:large',
    ]);
  });

  test('takes the first size of a creature with two, and medium for one that names none we know', () => {
    const { wanted } = foesToPlace(
      [{ monsterId: 'dragon', count: 1 }],
      [],
      [monster('dragon', 'Dragón', ['huge', 'gargantuan'])],
    );
    expect(wanted[0]?.category).toBe('huge');
    expect(
      foesToPlace([{ monsterId: 'x', count: 1 }], [], [monster('x', 'X', ['colossal'])]).wanted[0]
        ?.category,
    ).toBe('medium');
  });

  test('counts the tokens of the creature already there and asks only for the rest, numbered on', () => {
    const { wanted } = foesToPlace(
      [{ monsterId: 'gul', count: 3 }],
      tokens('gul', null, 'sombra'),
      MONSTERS,
    );
    expect(wanted.map(({ label }) => label)).toStrictEqual(['Gul 2', 'Gul 3']);
  });

  test('asks for nothing when the board has all of them or more', () => {
    expect(
      foesToPlace([{ monsterId: 'gul', count: 2 }], tokens('gul', 'gul', 'gul'), MONSTERS).wanted,
    ).toStrictEqual([]);
    expect(
      foesToPlace([{ monsterId: 'gul', count: 1 }], tokens('gul'), MONSTERS).wanted,
    ).toStrictEqual([]);
  });

  test('adds up a creature the list names twice before it counts what is there', () => {
    const { wanted } = foesToPlace(
      [
        { monsterId: 'gul', count: 1 },
        { monsterId: 'sombra', count: 1 },
        { monsterId: 'gul', count: 1 },
      ],
      [],
      MONSTERS,
    );
    expect(wanted.map(({ label }) => label)).toStrictEqual(['Gul 1', 'Gul 2', 'Sombra']);
  });

  test('names the creatures the index does not have, with how many, and goes on with the rest', () => {
    const { wanted, unknown } = foesToPlace(
      [
        { monsterId: 'fantasma', count: 2 },
        { monsterId: 'gul', count: 1 },
      ],
      tokens('fantasma'),
      MONSTERS,
    );
    expect(unknown).toStrictEqual([{ monsterId: 'fantasma', count: 2 }]);
    expect(wanted.map(({ label }) => label)).toStrictEqual(['Gul']);
  });

  test('cuts a name that would not fit the label, leaving room for its number', () => {
    const long = 'N'.repeat(40);
    const [one, two] = foesToPlace(
      [{ monsterId: 'long', count: 2 }],
      [],
      [monster('long', long)],
    ).wanted;
    expect(one?.label).toBe(`${'N'.repeat(38)} 1`);
    expect(two?.label).toBe(`${'N'.repeat(38)} 2`);
    expect(two?.name).toBe(long);
    expect(
      foesToPlace([{ monsterId: 'long', count: 1 }], [], [monster('long', long)]).wanted[0]?.label,
    ).toBe(long);
    expect(
      foesToPlace([{ monsterId: 'long', count: 1 }], [], [monster('long', `${long}!`)]).wanted[0]
        ?.label,
    ).toBe(long);
  });

  test('cuts by letters, not by the halves of a pair', () => {
    const label = foesToPlace(
      [{ monsterId: 'p', count: 1 }],
      [],
      [monster('p', `${'a'.repeat(39)}😀😀`)],
    ).wanted[0]?.label;
    expect([...(label ?? '')]).toHaveLength(40);
    expect(label?.endsWith('😀')).toBe(true);
  });
});

import { describe, expect, test } from 'vitest';
import { foesToPlace } from '../../../../src/domain/board/encounter/foesToPlace';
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

describe('what an encounter still needs on a board', () => {
  test('numbers the foes of a creature that comes more than once', () => {
    const { wanted, unknown } = foesToPlace([{ monsterId: 'gul', count: 2 }], [], MONSTERS);
    expect(wanted).toStrictEqual([
      { label: 'Gul 1', name: 'Gul', monsterId: 'gul', category: 'medium' },
      { label: 'Gul 2', name: 'Gul', monsterId: 'gul', category: 'medium' },
    ]);
    expect(unknown).toStrictEqual([]);
  });

  test('go by the name the encounter gives them, which hides what they are', () => {
    const labels = (count: number) =>
      foesToPlace(
        [
          { monsterId: 'gul', count, name: 'La viuda' },
          { monsterId: 'gul', count: 1, name: 'Otra' },
        ],
        [{ monsterId: 'gul' }],
        MONSTERS,
      ).wanted.map(({ label, name }) => [label, name]);
    expect(labels(1)).toStrictEqual([['La viuda 2', 'Gul']]);
    expect(
      foesToPlace([{ monsterId: 'gul', count: 1, name: 'La viuda' }], [], MONSTERS).wanted[0]
        ?.label,
    ).toBe('La viuda');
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
});

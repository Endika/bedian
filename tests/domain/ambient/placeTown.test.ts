import { describe, expect, test } from 'vitest';
import { hasTownsfolk, placeTown, scriptOf } from '../../../src/domain/ambient/placeTown';
import type { Town } from '../../../src/domain/ambient/Town';
import { openMap, pawn } from '../board/moveFixtures';
import { MAREA, neighbour, ODO, personId, TOWN } from './townFixtures';

const alone = (size: number): Town => ({
  people: Array.from({ length: size }, (_, index) => neighbour(index + 1)),
  talks: [],
});
const talk = (...who: number[]) => who.map((n) => ({ who: personId(n), text: 'Hola.' }));
const spots = (...args: Parameters<typeof placeTown>) =>
  placeTown(...args).map(({ person, at }) => [person.name, at.x, at.y]);

describe('the script of somebody', () => {
  test('is called by their trade, tells who they are and greets', () => {
    expect(scriptOf(MAREA)).toStrictEqual({
      id: MAREA.id,
      name: 'Pescadera',
      description: 'Regatea por deporte.',
      category: 'ciudad',
      size: 'medium',
      behaviour: { kind: 'idle' },
      lines: ['¡Trucha fresca!', 'Mirar es gratis.'],
      reaction: 'greet',
    });
  });

  test('has their name when they have no trade, and wanders when they stroll', () => {
    expect(scriptOf(neighbour(3, { role: '' }))).toMatchObject({
      name: 'Vecino 3',
      behaviour: { kind: 'wander', radius: 4 },
    });
  });
});

test('a board has townsfolk when somebody of a place stands on it', () => {
  const guard = { ambientScript: 'guardia-de-ronda' };
  expect(hasTownsfolk([guard, { ambientScript: null }])).toBe(false);
  expect(hasTownsfolk([guard, { ambientScript: ODO.id }])).toBe(true);
});

describe('placing the people of a place', () => {
  test('spreads those who talk to nobody over the map', () => {
    expect(spots(openMap(8, 8), alone(4))).toStrictEqual([
      ['Vecino 1', 0, 1],
      ['Vecino 2', 0, 3],
      ['Vecino 3', 0, 5],
      ['Vecino 4', 0, 7],
    ]);
  });

  test('keeps together those who talk to each other, with a cell between them', () => {
    const [marea, odo] = placeTown(openMap(12, 12), TOWN);
    expect([marea?.person, odo?.person]).toStrictEqual([MAREA, ODO]);
    expect(marea?.at).toStrictEqual({ x: 0, y: 6 });
    expect(odo?.at).toStrictEqual({ x: 0, y: 4 });
  });

  test('a circle is made of all who are joined by some talk, whoever starts it', () => {
    const town = { ...alone(5), talks: [talk(3, 1), talk(4, 5), talk(3, 5)] };
    const placed = placeTown(openMap(20, 20), town).map(({ person }) => person.name);
    expect(placed).toStrictEqual(['Vecino 1', 'Vecino 3', 'Vecino 4', 'Vecino 5', 'Vecino 2']);
  });

  test('those of one talk are not mixed with those of another', () => {
    const town = { ...alone(4), talks: [talk(1, 3), talk(2, 4)] };
    const placed = placeTown(openMap(20, 20), town).map(({ person }) => person.name);
    expect(placed).toStrictEqual(['Vecino 1', 'Vecino 3', 'Vecino 2', 'Vecino 4']);
  });

  test('keeps a cell between each two of a talk of several', () => {
    const placed = placeTown(openMap(12, 12), { ...alone(4), talks: [talk(1, 2, 3, 4)] });
    const gaps = placed.flatMap(({ at }, index) =>
      placed
        .slice(index + 1)
        .map((other) => Math.max(Math.abs(at.x - other.at.x), Math.abs(at.y - other.at.y))),
    );
    expect(gaps).toHaveLength(6);
    expect(Math.min(...gaps)).toBe(2);
  });

  test('stands nobody on a token nor where the ground does not let them', () => {
    const map = openMap(3, 1, [pawn('k1', 0, 0)]);
    const walled = { ...map, terrain: ['normal', 'impassable', 'normal'] as typeof map.terrain };
    expect(spots(walled, alone(2))).toStrictEqual([['Vecino 1', 2, 0]]);
  });

  test('puts them side by side when there is no room to keep apart', () => {
    expect(spots(openMap(2, 1), TOWN)).toStrictEqual([
      ['Marea', 1, 0],
      ['Odo', 0, 0],
    ]);
  });

  test('puts nobody on a map with no ground, nor when there is nobody', () => {
    const map = openMap(1, 1, [pawn('k1', 0, 0)]);
    expect(placeTown(map, TOWN)).toStrictEqual([]);
    expect(placeTown(openMap(2, 2), { people: [], talks: [] })).toStrictEqual([]);
  });
});

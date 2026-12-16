import { describe, expect, it } from 'vitest';
import type { Cell } from '../../../../src/domain/board/edges';
import { emptyFog, fogCellState, mergeFog } from '../../../../src/domain/board/fog/FogMemory';
import type { Edge, GridMap, Light, MapToken } from '../../../../src/domain/board/GridMap';
import { MAX_LIGHT_FEET } from '../../../../src/domain/board/GridMap';
import { computeVisibility } from '../../../../src/domain/board/visibility/computeVisibility';
import { lightLevels, lightReach } from '../../../../src/domain/board/visibility/lightLevels';
import { buildOpacity, SIGHT_SCALE } from '../../../../src/domain/board/visibility/opacity';
import { srdVision } from '../../../../src/domain/mechanics/srd/srdVision';
import { createGlowReach } from '../../../../src/ui/maps/glowReach';
import { openMap, withEdge } from '../moveFixtures';
import { torch } from './visibilityFixtures';

const WALL: Edge = { kind: 'wall' };
const CLOSED: Edge = { kind: 'door', state: 'closed' };
const LOCKED: Edge = { kind: 'door', state: 'locked' };
const SECRET: Edge = { kind: 'secretDoor', state: 'closed' };
const WINDOW: Edge = { kind: 'window' };
const OPEN: Edge = { kind: 'door', state: 'open' };

type Border = [Cell, Cell, Edge];

const viewer = (at: Cell): MapToken => ({
  id: 'V',
  x: at.x,
  y: at.y,
  size: 1,
  category: 'medium',
  label: 'V',
  kind: 'player',
  side: 'party',
  hidden: false,
  monsterId: null,
  ownerId: null,
});

const at = (x: number, y: number): Cell => ({ x, y });

/** The cells that `rows` marks with `n` or `f`, and a wall on every side where a cell of one meets a cell of the other, except where `openings` say otherwise. */
function sealed(rows: readonly string[], openings: readonly Border[] = []): Border[] {
  const borders: Border[] = [];
  rows.forEach((row, y) => {
    [...row].forEach((char, x) => {
      for (const next of [at(x + 1, y), at(x, y + 1)]) {
        if (rows[next.y]?.[next.x] === undefined || rows[next.y]?.[next.x] === char) continue;
        const opening = openings.find(
          ([a, b]) =>
            (a.x === x && a.y === y && b.x === next.x && b.y === next.y) ||
            (b.x === x && b.y === y && a.x === next.x && a.y === next.y),
        );
        borders.push(opening ?? [at(x, y), next, WALL]);
      }
    });
  });
  return borders;
}

const cellsOf = (rows: readonly string[], mark: string): Cell[] =>
  rows.flatMap((row, y) => [...row].flatMap((char, x) => (char === mark ? [at(x, y)] : [])));

type Scene = {
  name: string;
  width: number;
  height: number;
  borders: Border[];
  /** Where a light is put, against a wall or on a corner. */
  lights: Cell[];
  /** The cells that nothing on the other side of the walls may reach. */
  far: Cell[];
};

const scene = (
  name: string,
  rows: readonly string[],
  lights: Cell[],
  openings: Border[] = [],
): Scene => ({
  name,
  width: (rows[0] as string).length,
  height: rows.length,
  borders: sealed(rows, openings),
  lights,
  far: cellsOf(rows, 'f'),
});

const SCENES: Scene[] = [
  scene(
    'an L corridor',
    ['fffff', 'nnnnf', 'fffnf', 'fffnf', 'fffff'],
    [at(0, 1), at(2, 1), at(3, 1), at(3, 2), at(3, 3)],
  ),
  scene(
    'a wall corner meeting a closed secret door',
    ['nnnnnn', 'nnnnnn', 'fffnnn', 'fffnnn', 'fffnnn'],
    [at(2, 1), at(3, 1), at(3, 2), at(3, 3)],
    [[at(2, 3), at(3, 3), SECRET]],
  ),
  scene(
    'a closed door in a wall',
    ['nnnnn', 'nnnnn', 'fffff', 'fffff'],
    [at(2, 1), at(1, 1), at(0, 1), at(4, 1)],
    [[at(2, 1), at(2, 2), CLOSED]],
  ),
  scene(
    'a locked door in a wall',
    ['nnnnn', 'nnnnn', 'fffff', 'fffff'],
    [at(2, 1), at(1, 1), at(3, 1)],
    [[at(2, 1), at(2, 2), LOCKED]],
  ),
  {
    name: 'two walls that touch only at a vertex',
    width: 3,
    height: 3,
    borders: [
      [at(0, 0), at(0, 1), WALL],
      [at(0, 1), at(1, 1), WALL],
    ],
    lights: [at(0, 0), at(1, 0), at(1, 1)],
    far: [at(0, 1)],
  },
  {
    name: 'a wall that ends at a window',
    width: 8,
    height: 4,
    borders: [0, 1, 2, 3, 5, 6, 7]
      .map((x): Border => [at(x, 1), at(x, 2), WALL])
      .concat([[at(4, 1), at(4, 2), WINDOW]]),
    lights: [at(3, 1), at(4, 1), at(0, 1)],
    far: [at(0, 2), at(1, 2), at(0, 3), at(1, 3)],
  },
];

/** The scene as a map with its viewer, where the light is, and the fog on. */
function mapOf(sceneOf: Scene, light: Cell, borders: readonly Border[] = sceneOf.borders): GridMap {
  const base = openMap(sceneOf.width, sceneOf.height, [viewer(light)]);
  return borders.reduce((map, [a, b, edge]) => withEdge(map, a, b, edge), base);
}

const indexOf = (map: GridMap, cell: Cell): number => cell.y * map.width + cell.x;

const FEET = [20, 60, 120, MAX_LIGHT_FEET] as const;

/** Every far cell, with the light on each of the places the scene gives it. */
function expectNothingBeyond(sceneOf: Scene, feet: number, borders = sceneOf.borders) {
  for (const place of sceneOf.lights) {
    const map = mapOf(sceneOf, place, borders);
    const light: Light = torch(place.x, place.y, feet, feet);
    const opacity = buildOpacity(map, SIGHT_SCALE);
    const reach = lightReach(map, opacity, light);
    const flicker = lightReach(map, opacity, light, 3);
    const levels = lightLevels(map, opacity, [light], srdVision);
    const seen = computeVisibility(
      map,
      [{ tokenId: 'V', senses: { darkvisionFeet: feet } }],
      [light],
      srdVision,
    );
    const memory = mergeFog(emptyFog(map.width, map.height), seen);
    const rects = createGlowReach()(map, light);
    for (const far of sceneOf.far) {
      const where = `(${far.x}, ${far.y}) from (${place.x}, ${place.y})`;
      const index = indexOf(map, far);
      expect(reach[index], `${where}: reach`).toBe(0);
      expect(flicker[index], `${where}: reach with flicker`).toBe(0);
      expect(levels[index], `${where}: light`).toBe(map.ambientLight);
      expect(seen.inSight[index], `${where}: sight`).toBe(false);
      expect(seen.perceived[index], `${where}: perceived`).toBe('dark');
      expect(fogCellState(memory, seen, index), `${where}: fog`).toBe('unexplored');
      const glowing = rects.some(
        (rect) =>
          far.x >= rect.x &&
          far.x < rect.x + rect.width &&
          far.y >= rect.y &&
          far.y < rect.y + rect.height,
      );
      expect(glowing, `${where}: glow`).toBe(false);
    }
  }
}

describe('a light never reveals what is behind a wall, a closed door or a corner', () => {
  for (const sceneOf of SCENES) {
    describe(sceneOf.name, () => {
      it.each(FEET)('with a light of %i feet and as much dim', (feet) => {
        expectNothingBeyond(sceneOf, feet);
      });
    });
  }
});

describe('the same places once the way is open', () => {
  const door = scene('a door', ['nnnnn', 'nnnnn', 'fffff', 'fffff'], [at(2, 1)]);
  const through = (edge: Edge): { seen: boolean; reached: number; lit: string; sight: string } => {
    const map = mapOf(door, at(2, 1), [
      ...door.borders.filter(([a, b]) => !(a.x === 2 && b.x === 2 && a.y === 1)),
      [at(2, 1), at(2, 2), edge],
    ]);
    const light = torch(2, 1, 60, 60);
    const opacity = buildOpacity(map, SIGHT_SCALE);
    const result = computeVisibility(map, [{ tokenId: 'V' }], [light], srdVision);
    const index = indexOf(map, at(2, 3));
    return {
      seen: result.inSight[index] === true,
      reached: lightReach(map, opacity, light)[index] as number,
      lit: lightLevels(map, opacity, [light], srdVision)[index] as string,
      sight: result.perceived[index] as string,
    };
  };

  it.each([
    ['an open door', OPEN],
    ['a window', WINDOW],
  ])('reaches the cell behind %s', (_name, edge) => {
    const result = through(edge);
    expect(result.seen).toBe(true);
    expect(result.reached).toBe(1);
    expect(result.lit).not.toBe('dark');
    expect(result.sight).not.toBe('dark');
  });

  it('does not once the same door is shut', () => {
    expect(through(CLOSED)).toEqual({
      seen: false,
      reached: 0,
      lit: 'dark',
      sight: 'dark',
    });
  });
});

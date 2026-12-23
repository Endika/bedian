import { describe, expect, it } from 'vitest';
import type { Cell } from '../../../../src/domain/board/edges';
import type { Edge, GridMap, MapToken } from '../../../../src/domain/board/GridMap';
import { computeVisibility } from '../../../../src/domain/board/visibility/computeVisibility';
import { lightLevels, lightReach } from '../../../../src/domain/board/visibility/lightLevels';
import { buildOpacity, SIGHT_SCALE } from '../../../../src/domain/board/visibility/opacity';
import { srdVision } from '../../../../src/domain/mechanics/srd/srdVision';
import { openMap, withEdge } from '../moveFixtures';
import { torch } from './visibilityFixtures';

const WALL: Edge = { kind: 'wall' };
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

/** The scene as a map with its viewer, where the light is, and the fog on. */
function mapOf(sceneOf: Scene, light: Cell, borders: readonly Border[] = sceneOf.borders): GridMap {
  const base = openMap(sceneOf.width, sceneOf.height, [viewer(light)]);
  return borders.reduce((map, [a, b, edge]) => withEdge(map, a, b, edge), base);
}

const indexOf = (map: GridMap, cell: Cell): number => cell.y * map.width + cell.x;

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

  it.each([['an open door', OPEN]])('reaches the cell behind %s', (_name, edge) => {
    const result = through(edge);
    expect(result.seen).toBe(true);
    expect(result.reached).toBe(1);
    expect(result.lit).not.toBe('dark');
    expect(result.sight).not.toBe('dark');
  });
});

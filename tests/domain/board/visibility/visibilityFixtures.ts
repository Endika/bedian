import {
  type Cell,
  emptyEdges,
  horizontalIndex,
  verticalIndex,
} from '../../../../src/domain/board/edges';
import type {
  Edge,
  GridMap,
  Light,
  MapToken,
  SizeCategory,
} from '../../../../src/domain/board/GridMap';
import { openMap } from '../moveFixtures';

const EDGES: Readonly<Record<string, Edge>> = {
  ' ': { kind: 'none' },
  '#': { kind: 'wall' },
  '~': { kind: 'window' },
  d: { kind: 'door', state: 'closed' },
  o: { kind: 'door', state: 'open' },
  l: { kind: 'door', state: 'locked' },
  s: { kind: 'secretDoor', state: 'closed' },
  u: { kind: 'secretDoor', state: 'open' },
};

const CATEGORY_OF_SIZE: readonly SizeCategory[] = [
  'medium',
  'medium',
  'large',
  'huge',
  'gargantuan',
];

/**
 * A map drawn on the doubled grid: `2 * height + 1` rows of `2 * width + 1` characters. Cells sit
 * on odd columns and rows: `.` for an empty one, a capital letter for a token of that id (a block
 * of the same letter, as many cells on a side, is one larger token). Between cells, the border:
 * `#` wall, `~` window, `d` closed door, `o` open door, `l` locked door, `s` secret door, `u`
 * secret door left open, or a space for nothing. Whatever sits at the letters is ignored.
 */
export function drawMap(rows: readonly string[], overrides: Partial<GridMap> = {}): GridMap {
  const height = (rows.length - 1) / 2;
  const width = ((rows[0] as string).length - 1) / 2;
  if (
    !Number.isInteger(height) ||
    !Number.isInteger(width) ||
    rows.some((row) => row.length !== 2 * width + 1)
  ) {
    throw new Error(
      `The drawing is not 2 * height + 1 rows of 2 * width + 1 characters: ${rows.join('|')}`,
    );
  }
  const base = openMap(width, height);
  const horizontal = [...emptyEdges(width, height).horizontal];
  const vertical = [...emptyEdges(width, height).vertical];
  const letters = new Map<string, { x: number; y: number; letter: string }[]>();
  for (let row = 0; row < rows.length; row++) {
    const line = rows[row] as string;
    for (let column = 0; column < line.length; column++) {
      const char = line.charAt(column);
      const isCell = row % 2 === 1 && column % 2 === 1;
      const x = column >> 1;
      const y = row >> 1;
      if (isCell && char !== '.') {
        const cells = letters.get(char) ?? [];
        cells.push({ x, y, letter: char });
        letters.set(char, cells);
      } else if (!isCell && (row % 2) + (column % 2) === 1) {
        const edge = EDGES[char];
        if (edge === undefined) throw new Error(`No border is drawn as "${char}"`);
        if (row % 2 === 0) horizontal[horizontalIndex(width, x, y)] = edge;
        else vertical[verticalIndex(width, x, y)] = edge;
      }
    }
  }
  const tokens: MapToken[] = [...letters.entries()].map(([id, cells]) => {
    const size = Math.sqrt(cells.length);
    return {
      id,
      x: Math.min(...cells.map((cell) => cell.x)),
      y: Math.min(...cells.map((cell) => cell.y)),
      size,
      category: CATEGORY_OF_SIZE[size] as SizeCategory,
      label: id,
      kind: 'player',
      side: 'party',
      hidden: false,
      monsterId: null,
      ownerId: null,
    };
  });
  return { ...base, edges: { horizontal, vertical }, tokens, ...overrides };
}

export const torch = (x: number, y: number, brightFeet = 20, dimFeet = 20): Light => ({
  id: `light-${x}-${y}`,
  x,
  y,
  brightFeet,
  dimFeet,
  color: '#ffcc66',
  flicker: 'none',
  tokenId: null,
});

/** The cells as rows of text: `@` the origin, `x` a cell that is in sight, `.` one that is not. */
export function pictureOf(
  map: GridMap,
  inSight: (x: number, y: number) => boolean,
  origin?: Cell,
): string[] {
  return Array.from({ length: map.height }, (_, y) =>
    Array.from({ length: map.width }, (_, x) =>
      origin?.x === x && origin.y === y ? '@' : inSight(x, y) ? 'x' : '.',
    ).join(''),
  );
}

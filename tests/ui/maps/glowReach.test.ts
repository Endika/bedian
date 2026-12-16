import { describe, expect, test } from 'vitest';
import type { Light } from '../../../src/domain/board/GridMap';
import { cellRects, createGlowReach } from '../../../src/ui/maps/glowReach';
import { openMap } from '../../domain/board/moveFixtures';
import { drawMap, torch } from '../../domain/board/visibility/visibilityFixtures';

const mask = (rows: string[]) =>
  Uint8Array.from(rows.join('').split(''), (char) => (char === 'x' ? 1 : 0));

describe('cellRects', () => {
  test('joins the runs of a row, and the runs above and below that are the same', () => {
    expect(cellRects(mask(['.xx.', '.xx.', 'x..x', '....']), 4)).toEqual([
      { x: 1, y: 0, width: 2, height: 2 },
      { x: 0, y: 2, width: 1, height: 1 },
      { x: 3, y: 2, width: 1, height: 1 },
    ]);
  });

  test('keeps apart runs that only touch, and a run that stops and starts again', () => {
    expect(cellRects(mask(['xx.', 'xxx', 'x.x', 'xx.']), 3)).toEqual([
      { x: 0, y: 0, width: 2, height: 1 },
      { x: 0, y: 1, width: 3, height: 1 },
      { x: 0, y: 2, width: 1, height: 1 },
      { x: 2, y: 2, width: 1, height: 1 },
      { x: 0, y: 3, width: 2, height: 1 },
    ]);
  });

  test('has none for a mask with nothing marked', () => {
    expect(cellRects(mask(['...', '...']), 3)).toEqual([]);
  });

  test('takes a run that ends at the edge of the row', () => {
    expect(cellRects(mask(['.xx']), 3)).toEqual([{ x: 1, y: 0, width: 2, height: 1 }]);
  });
});

describe('createGlowReach', () => {
  const walled = drawMap(['           ', ' . . .#. . ', '           ']);
  const lamp = torch(0, 0, 20, 20);

  test('reaches the cells of the light and stops at a wall, but not at a window', () => {
    const reach = createGlowReach();
    expect(reach(walled, lamp)).toEqual([{ x: 0, y: 0, width: 3, height: 1 }]);
    const windowed = drawMap(['           ', ' . . .~. . ', '           ']);
    expect(createGlowReach()(windowed, lamp)).toEqual([{ x: 0, y: 0, width: 5, height: 1 }]);
  });

  test('keeps what it worked out while the edges, the light and the grid are the same', () => {
    const reach = createGlowReach();
    const first = reach(walled, lamp);
    expect(reach({ ...walled, terrain: [...walled.terrain] }, lamp)).toBe(first);
  });

  test('works it out again when the walls, the size, the grid feet or the light change', () => {
    const reach = createGlowReach();
    const first = reach(walled, lamp);
    const open = { ...walled, edges: openMap(5, 1).edges };
    expect(reach(open, lamp)).toEqual([{ x: 0, y: 0, width: 5, height: 1 }]);
    expect(reach(walled, lamp)).toEqual(first);
    expect(reach(walled, lamp)).not.toBe(reach(walled, { ...lamp }));
    expect(reach({ ...walled, cellFeet: 10 }, lamp)).toEqual([{ x: 0, y: 0, width: 3, height: 1 }]);
    expect(reach({ ...walled, cellFeet: 5 }, { ...lamp, dimFeet: 5 })).toEqual([
      { x: 0, y: 0, width: 3, height: 1 },
    ]);
  });

  test('works out the walls again when the map is as wide as before but not as tall, or the other way round', () => {
    const reach = createGlowReach();
    const wide = openMap(3, 2);
    const far = torch(0, 0, 100, 100);
    expect(reach(wide, far)).toEqual([{ x: 0, y: 0, width: 3, height: 2 }]);
    expect(reach({ ...wide, height: 1 }, far)).toEqual([{ x: 0, y: 0, width: 3, height: 1 }]);
    expect(reach({ ...wide, width: 2 }, far)).toEqual([{ x: 0, y: 0, width: 2, height: 2 }]);
  });

  test('follows the token that carries a light, and keeps it while the tokens are the same', () => {
    const map = drawMap(['           ', ' . . .#A . ', '           '].map((r) => r));
    const carried: Light = { ...torch(0, 0, 20, 20), tokenId: 'A' };
    const reach = createGlowReach();
    const rects = reach(map, carried);
    expect(rects).toEqual([{ x: 3, y: 0, width: 2, height: 1 }]);
    expect(reach({ ...map, terrain: [...map.terrain] }, carried)).toBe(rects);
    const moved = { ...map, tokens: map.tokens.map((token) => ({ ...token, x: 0 })) };
    expect(reach(moved, carried)).toEqual([{ x: 0, y: 0, width: 3, height: 1 }]);
  });

  test('does not look at the tokens for a fixed light', () => {
    const reach = createGlowReach();
    const first = reach(walled, lamp);
    expect(reach({ ...walled, tokens: [...walled.tokens] }, lamp)).toBe(first);
  });

  test('has no blocks for a carried light whose token is not on the map', () => {
    expect(createGlowReach()(walled, { ...lamp, tokenId: 'gone' })).toEqual([]);
  });
});

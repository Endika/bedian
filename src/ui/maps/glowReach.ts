import { FLICKER_REACH } from '../../application/board/flicker';
import type { GridMap, Light } from '../../domain/board/GridMap';
import { lightReach } from '../../domain/board/visibility/lightLevels';
import { buildOpacity, type Opacity, SIGHT_SCALE } from '../../domain/board/visibility/opacity';

/** A block of cells, in cells. */
export type CellRect = { x: number; y: number; width: number; height: number };

/** The cells a light reaches, of a map, as the blocks that cover them. */
export type GlowReach = (map: GridMap, light: Light) => readonly CellRect[];

/** The marked cells of a mask by `y * width + x` as blocks: runs along a row, joined to the run above when it is the same. */
export function cellRects(mask: Uint8Array, width: number): CellRect[] {
  const rects: CellRect[] = [];
  let above = new Map<string, CellRect>();
  for (let y = 0; y * width < mask.length; y++) {
    const row = new Map<string, CellRect>();
    for (let x = 0; x < width; x++) {
      if (mask[y * width + x] === 0) continue;
      let end = x;
      while (end + 1 < width && mask[y * width + end + 1] === 1) end++;
      const key = `${x}:${end}`;
      const rect = above.get(key);
      if (rect) {
        rect.height++;
        row.set(key, rect);
      } else {
        const fresh = { x, y, width: end - x + 1, height: 1 };
        rects.push(fresh);
        row.set(key, fresh);
      }
      x = end;
    }
    above = row;
  }
  return rects;
}

/** What a light's blocks were worked out from: the walls and size of the map, and the tokens for a carried light. */
type Kept = {
  edges: GridMap['edges'];
  width: number;
  height: number;
  tokens: GridMap['tokens'] | null;
  rects: CellRect[];
};

/**
 * How many cells past its outer radius a light is worked out, so that a flickering glow, which swells
 * by up to `FLICKER_REACH`, never meets the straight edge of the reach in the open: the glow is a
 * circle of up to `outer * (1 + FLICKER_REACH)` cells and the reach a square that ends half a cell
 * past its last cell.
 */
const flickerCells = (map: GridMap, light: Light): number =>
  Math.ceil(((light.brightFeet + light.dimFeet) / map.cellFeet) * FLICKER_REACH + 0.5);

/**
 * The reach of each light, worked out from the walls with the domain's own sight and kept while the
 * edges, the size and (for a carried light) the tokens stay the same objects, so a frame that only
 * flickers the lights costs a lookup. A kept entry holds only what the editor history already keeps,
 * never the sight grid, which is big.
 */
export function createGlowReach(): GlowReach {
  let sight: { edges: GridMap['edges']; width: number; height: number; opacity: Opacity } | null =
    null;
  const kept = new WeakMap<Light, Kept>();

  function opacityOf(map: GridMap): Opacity {
    if (sight?.edges === map.edges && sight.width === map.width && sight.height === map.height) {
      return sight.opacity;
    }
    const opacity = buildOpacity(map, SIGHT_SCALE);
    sight = { edges: map.edges, width: map.width, height: map.height, opacity };
    return opacity;
  }

  return (map, light) => {
    const { edges, width, height } = map;
    const tokens = light.tokenId === null ? null : map.tokens;
    const known = kept.get(light);
    if (
      known?.edges === edges &&
      known.width === width &&
      known.height === height &&
      known.tokens === tokens
    ) {
      return known.rects;
    }
    const mask = lightReach(map, opacityOf(map), light, flickerCells(map, light));
    const rects = cellRects(mask, width);
    kept.set(light, { edges, width, height, tokens, rects });
    return rects;
  };
}

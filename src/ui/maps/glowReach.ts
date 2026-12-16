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

type Kept = {
  opacity: Opacity;
  tokens: GridMap['tokens'] | null;
  cellFeet: number;
  rects: CellRect[];
};

/**
 * The reach of each light, worked out from the walls with the domain's own sight and kept while the
 * edges, the grid, the light and (for a carried light) the tokens stay the same objects, so a frame
 * that only flickers the lights costs a lookup.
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
    const opacity = opacityOf(map);
    const tokens = light.tokenId === null ? null : map.tokens;
    const known = kept.get(light);
    if (known?.opacity === opacity && known.tokens === tokens && known.cellFeet === map.cellFeet) {
      return known.rects;
    }
    const rects = cellRects(lightReach(map, opacity, light), map.width);
    kept.set(light, { opacity, tokens, cellFeet: map.cellFeet, rects });
    return rects;
  };
}

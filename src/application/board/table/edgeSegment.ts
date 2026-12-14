import type { EdgeAddress } from '../../../domain/board/edges';

/** An edge as a line on the map, in cells from its top left corner. */
export type Segment = { x1: number; y1: number; x2: number; y2: number };

/** Where an edge lies, which the index of a map of that width says: a row of `width` horizontal edges or of `width + 1` vertical ones. */
export function edgeSegment(width: number, { axis, index }: EdgeAddress): Segment {
  if (axis === 'horizontal') {
    const x = index % width;
    const y = Math.floor(index / width);
    return { x1: x, y1: y, x2: x + 1, y2: y };
  }
  const x = index % (width + 1);
  const y = Math.floor(index / (width + 1));
  return { x1: x, y1: y, x2: x, y2: y + 1 };
}

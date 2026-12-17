import type { GridMap, PlacedProp, PropRotation } from '../../../src/domain/board/GridMap';

let counter = 0;

/** A prop of the catalogue placed with its top left cell at (`x`, `y`); the id is new each time unless given. */
export function placed(
  propId: string,
  x: number,
  y: number,
  rotation: PropRotation = 0,
  id = `p${++counter}`,
): PlacedProp {
  return { id, propId, x, y, rotation };
}

export const withProps = (map: GridMap, props: readonly PlacedProp[]): GridMap => ({
  ...map,
  props,
});

import type { EdgeAddress } from '../../../domain/board/edges';
import type { GridMap } from '../../../domain/board/GridMap';
import { createZone, updateZone } from './EditorCommand';
import { nextNumberedZoneName } from './entities';

/** The difficulty of a secret zone that a secret door gets, the one a table starts from. */
export const SECRET_DOOR_DC = 15;

const DOOR_ZONE_LABEL = 'Puerta secreta';

/** The cells of the map on either side of an edge: two, or one for an edge on the border. */
function cellsBeside(map: GridMap, { axis, index }: EdgeAddress): number[] {
  const { width, height } = map;
  const across = axis === 'horizontal' ? width : width + 1;
  const x = index % across;
  const y = Math.floor(index / across);
  const sides =
    axis === 'horizontal'
      ? [
          { x, y: y - 1 },
          { x, y },
        ]
      : [
          { x: x - 1, y },
          { x, y },
        ];
  return sides
    .filter((side) => side.x >= 0 && side.y >= 0 && side.x < width && side.y < height)
    .map((side) => side.y * width + side.x);
}

/** The cells beside each secret door of the map. */
function secretDoors(map: GridMap): number[][] {
  return (['horizontal', 'vertical'] as const).flatMap((axis) =>
    map.edges[axis].flatMap((edge, index) =>
      edge.kind === 'secretDoor' ? [cellsBeside(map, { axis, index })] : [],
    ),
  );
}

/** Whether a find could reveal the door beside these cells: a secret zone with a difficulty touches one of them. */
const hasFinder = (map: GridMap, cells: readonly number[]): boolean =>
  map.zones.some(
    (zone) =>
      zone.kind === 'secret' && zone.dc !== null && cells.some((cell) => zone.cells.includes(cell)),
  );

/** How many secret doors no find could reveal yet: the game master would have to open them by hand. */
export const unfindableDoors = (map: GridMap): number =>
  secretDoors(map).filter((cells) => !hasFinder(map, cells)).length;

/**
 * The map with a `secret` zone, with a difficulty of `SECRET_DOOR_DC`, on the cells beside each secret door that
 * could not be found, so that whoever notices it is told and the door appears. A zone that already reaches
 * a door, one that was there or one made for the door before it, is enough for it.
 */
export function makeDoorsFindable(map: GridMap, newId: () => string): GridMap {
  return secretDoors(map).reduce((current, cells) => {
    if (hasFinder(current, cells)) return current;
    const id = newId();
    const name = nextNumberedZoneName(current, DOOR_ZONE_LABEL);
    return updateZone(createZone(current, { id, kind: 'secret', name, cells }), id, {
      dc: SECRET_DOOR_DC,
    });
  }, map);
}

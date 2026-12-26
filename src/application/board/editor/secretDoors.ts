import type { EdgeAddress } from '../../../domain/board/edges';
import { type GridMap, SECRET_DOOR_DC, SECRET_DOOR_NAME } from '../../../domain/board/GridMap';
import { createZone, updateZone } from './commands/zones';
import { nextNumberedZoneName } from './entities';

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

function secretDoors(map: GridMap): number[][] {
  return (['horizontal', 'vertical'] as const).flatMap((axis) =>
    map.edges[axis].flatMap((edge, index) =>
      edge.kind === 'secretDoor' ? [cellsBeside(map, { axis, index })] : [],
    ),
  );
}

/** A find reveals a door only through a secret zone with a difficulty beside it. */
const hasFinder = (map: GridMap, cells: readonly number[]): boolean =>
  map.zones.some(
    (zone) =>
      zone.kind === 'secret' && zone.dc !== null && cells.some((cell) => zone.cells.includes(cell)),
  );

export const unfindableDoors = (map: GridMap): number =>
  secretDoors(map).filter((cells) => !hasFinder(map, cells)).length;

/** A zone already reaching a door is enough for it. */
export function makeDoorsFindable(map: GridMap, newId: () => string): GridMap {
  return secretDoors(map).reduce((current, cells) => {
    if (hasFinder(current, cells)) return current;
    const id = newId();
    const name = nextNumberedZoneName(current, SECRET_DOOR_NAME);
    return updateZone(createZone(current, { id, kind: 'secret', name, cells }), id, {
      dc: SECRET_DOOR_DC,
    });
  }, map);
}

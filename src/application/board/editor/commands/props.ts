import {
  type GridMap,
  type PlacedProp,
  PROP_ROTATIONS,
  type PropRotation,
} from '../../../../domain/board/GridMap';
import { propsOf } from '../../../../domain/board/props';
import { accepted } from './accepted';

/** A prop of the catalogue with its top left cell once turned; the same map when it would not fit there (outside, over another prop, unknown, too many). */
export function placeProp(
  map: GridMap,
  propId: string,
  at: { x: number; y: number },
  rotation: PropRotation,
  newId: () => string,
): GridMap {
  const prop = { id: newId(), propId, x: at.x, y: at.y, rotation };
  return accepted({ ...map, props: [...propsOf(map), prop] }, map);
}

/** The map with the prop `id` changed into what `change` makes of it; the same map when it does not exist or the change would not fit. */
function withProp(map: GridMap, id: string, change: (prop: PlacedProp) => PlacedProp): GridMap {
  const current = propsOf(map).find((prop) => prop.id === id);
  if (!current) return map;
  const changed = change(current);
  return accepted(
    { ...map, props: propsOf(map).map((prop) => (prop === current ? changed : prop)) },
    map,
  );
}

export const moveProp = (map: GridMap, id: string, to: { x: number; y: number }): GridMap =>
  withProp(map, id, (prop) => ({ ...prop, x: to.x, y: to.y }));

/** A quarter turn clockwise about the top left cell; the same map when the turned prop would not fit. */
export const rotateProp = (map: GridMap, id: string): GridMap =>
  withProp(map, id, (prop) => ({ ...prop, rotation: nextRotation(prop.rotation) }));

/** The quarter turn after `rotation`, clockwise. */
export const nextRotation = (rotation: PropRotation): PropRotation =>
  PROP_ROTATIONS[(PROP_ROTATIONS.indexOf(rotation) + 1) % PROP_ROTATIONS.length] as PropRotation;

/** The map without the prop; the same map when there is none with that id. */
export function deleteProp(map: GridMap, id: string): GridMap {
  const props = propsOf(map);
  if (!props.some((prop) => prop.id === id)) return map;
  const rest = props.filter((prop) => prop.id !== id);
  const { props: _gone, ...bare } = map;
  return rest.length === 0 ? bare : { ...map, props: rest };
}

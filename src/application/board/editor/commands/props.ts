import {
  type GridMap,
  type PlacedProp,
  PROP_ROTATIONS,
  type PropRotation,
} from '../../../../domain/board/GridMap';
import { propsOf } from '../../../../domain/board/props';
import { accepted } from './accepted';

/** `x`, `y` is the top left cell once turned. The same map when it does not fit. */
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

/** The same map when there is no such prop or the change does not fit. */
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

/** Clockwise about the top left cell; the same map when it does not fit. */
export const rotateProp = (map: GridMap, id: string): GridMap =>
  withProp(map, id, (prop) => ({ ...prop, rotation: nextRotation(prop.rotation) }));

export const nextRotation = (rotation: PropRotation): PropRotation =>
  PROP_ROTATIONS[(PROP_ROTATIONS.indexOf(rotation) + 1) % PROP_ROTATIONS.length] as PropRotation;

export function deleteProp(map: GridMap, id: string): GridMap {
  const props = propsOf(map);
  if (!props.some((prop) => prop.id === id)) return map;
  const rest = props.filter((prop) => prop.id !== id);
  const { props: _gone, ...bare } = map;
  return rest.length === 0 ? bare : { ...map, props: rest };
}

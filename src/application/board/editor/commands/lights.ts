import type { FlickerKind, GridMap, Light } from '../../../../domain/board/GridMap';
import { accepted, unchanged } from './accepted';

export type LightDraft = {
  id: string;
  x: number;
  y: number;
  brightFeet: number;
  dimFeet: number;
  color: string;
  flicker: FlickerKind;
};

const lightAt = (map: GridMap, x: number, y: number): boolean =>
  map.lights.some((light) => light.x === x && light.y === y);

/** A fixed light on the cell; the same map when the cell already has one, is outside, or the radii or colour are not valid. */
export function placeLight(map: GridMap, draft: LightDraft): GridMap {
  if (lightAt(map, draft.x, draft.y)) return map;
  const light: Light = { ...draft, tokenId: null };
  return accepted({ ...map, lights: [...map.lights, light] }, map);
}

function withLight(map: GridMap, id: string, change: (light: Light) => Light | null): GridMap {
  const current = map.lights.find((light) => light.id === id);
  if (!current) return map;
  const changed = change(current);
  const lights = map.lights.flatMap((light) =>
    light !== current ? [light] : changed === null ? [] : [changed],
  );
  return accepted({ ...map, lights }, map);
}

/** Moves a fixed light; a light a token carries goes where its token goes, so it stays put. */
export function moveLight(map: GridMap, id: string, to: { x: number; y: number }): GridMap {
  const current = map.lights.find((light) => light.id === id);
  if (!current || current.tokenId !== null) return map;
  if (lightAt(map, to.x, to.y)) return map;
  return withLight(map, id, (light) => ({ ...light, x: to.x, y: to.y }));
}

export type LightPatch = Partial<Pick<Light, 'brightFeet' | 'dimFeet' | 'color' | 'flicker'>>;

export function updateLight(map: GridMap, id: string, patch: LightPatch): GridMap {
  const current = map.lights.find((light) => light.id === id);
  if (!current || unchanged(current, patch)) return map;
  return withLight(map, id, (light) => ({ ...light, ...patch }));
}

export const deleteLight = (map: GridMap, id: string): GridMap => withLight(map, id, () => null);

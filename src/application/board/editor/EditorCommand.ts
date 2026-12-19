import { assertGridMap } from '../../../domain/board/assertGridMap';
import { sameClue } from '../../../domain/board/clues';
import type { DiagonalCell } from '../../../domain/board/edgeShapes';
import {
  type EdgeAddress,
  emptyEdges,
  horizontalIndex,
  NO_EDGE,
  sameEdge,
  verticalIndex,
} from '../../../domain/board/edges';
import { fitsAt } from '../../../domain/board/footprint';
import {
  type AmbientLight,
  CLUE_ZONE_KINDS,
  type Clue,
  type Diagonal,
  type Edge,
  type FlickerKind,
  FOOTPRINT_OF,
  type GridMap,
  type Light,
  MAX_SIDE,
  type MapToken,
  type Material,
  MIN_SIDE,
  type PlacedProp,
  PROP_ROTATIONS,
  type PropRotation,
  type SizeCategory,
  type Terrain,
  type TokenKind,
  type TokenSide,
  TRAP_ZONE_KINDS,
  type Trap,
  type Zone,
  type ZoneKind,
} from '../../../domain/board/GridMap';
import { propBox, propsOf } from '../../../domain/board/props';
import type { SrdTrap } from '../../../domain/board/secrets/srdTraps';
import { sameTrap } from '../../../domain/board/traps';
import { PLACEABLE_SIDES, type PlaceableSide } from './entities';

export type Brush = 1 | 3;

const isSide = (value: number): boolean =>
  Number.isInteger(value) && value >= MIN_SIDE && value <= MAX_SIDE;

/** The map with `edge` on the border at `address`; the same map when the address is outside it or the edge is already there. */
export function paintEdge(map: GridMap, address: EdgeAddress, edge: Edge): GridMap {
  const current = map.edges[address.axis];
  const { index } = address;
  if (!Number.isInteger(index) || index < 0 || index >= current.length) return map;
  if (sameEdge(current[index] as Edge, edge)) return map;
  const next = current.slice();
  next[index] = edge;
  return { ...map, edges: { ...map.edges, [address.axis]: next } };
}

/** The map with `edge` on every border of `addresses`, which lie inside it; the same map when none of them changes. */
export function paintEdges(map: GridMap, addresses: readonly EdgeAddress[], edge: Edge): GridMap {
  const next = { horizontal: map.edges.horizontal.slice(), vertical: map.edges.vertical.slice() };
  let changed = false;
  for (const { axis, index } of addresses) {
    if (!sameEdge(next[axis][index] as Edge, edge)) {
      next[axis][index] = edge;
      changed = true;
    }
  }
  return changed ? { ...map, edges: next } : map;
}

export const eraseEdge = (map: GridMap, address: EdgeAddress): GridMap =>
  paintEdge(map, address, NO_EDGE);

/**
 * Paints the square of `brush` by `brush` cells centred on `cell`, cut at the borders of the map.
 * The same map when the centre is outside it or nothing would change.
 */
export function paintTerrain(
  map: GridMap,
  cell: { x: number; y: number },
  terrain: Terrain,
  brush: Brush,
): GridMap {
  const { width, height } = map;
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < width && y < height;
  if (!Number.isInteger(cell.x) || !Number.isInteger(cell.y) || !inside(cell.x, cell.y)) return map;
  const reach = (brush - 1) / 2;
  const next = map.terrain.slice();
  let changed = false;
  for (let y = cell.y - reach; y <= cell.y + reach; y++) {
    for (let x = cell.x - reach; x <= cell.x + reach; x++) {
      if (inside(x, y) && next[y * width + x] !== terrain) {
        next[y * width + x] = terrain;
        changed = true;
      }
    }
  }
  return changed ? { ...map, terrain: next } : map;
}

/** The map with `terrain` on the cells at `cells` (indices inside the map); the same map when none of them changes. */
export function paintTerrainCells(
  map: GridMap,
  cells: readonly number[],
  terrain: Terrain,
): GridMap {
  const next = map.terrain.slice();
  let changed = false;
  for (const cell of cells) {
    if (next[cell] !== terrain) {
      next[cell] = terrain;
      changed = true;
    }
  }
  return changed ? { ...map, terrain: next } : map;
}

/** The map with `diagonal` on the cells at `cells` (indices inside the map); the same map when none of them changes. */
export function paintDiagonalCells(
  map: GridMap,
  cells: readonly number[],
  diagonal: Diagonal,
): GridMap {
  const next = map.diagonals.slice();
  let changed = false;
  for (const cell of cells) {
    if (next[cell] !== diagonal) {
      next[cell] = diagonal;
      changed = true;
    }
  }
  return changed ? { ...map, diagonals: next } : map;
}

/**
 * The map with `edge` on every border of `edges` and the diagonal walls of `diagonals`, in one step so
 * that a shape is a single undo; the same map when none of them changes.
 */
export function paintShape(
  map: GridMap,
  edges: readonly EdgeAddress[],
  edge: Edge,
  diagonals: readonly DiagonalCell[],
): GridMap {
  const cellsOf = (kind: DiagonalCell['diagonal']) =>
    diagonals.filter(({ diagonal }) => diagonal === kind).map(({ cell }) => cell);
  const walled = paintDiagonalCells(
    paintEdges(map, edges, edge),
    cellsOf('backslash'),
    'backslash',
  );
  return paintDiagonalCells(walled, cellsOf('slash'), 'slash');
}

function keptCells<T extends { cells: readonly number[] }>(
  layers: readonly T[],
  from: GridMap,
  width: number,
  height: number,
): T[] {
  const kept: T[] = [];
  for (const item of layers) {
    const cells = item.cells
      .filter((cell) => cell % from.width < width && Math.floor(cell / from.width) < height)
      .map((cell) => Math.floor(cell / from.width) * width + (cell % from.width));
    if (cells.length > 0) kept.push({ ...item, cells });
  }
  return kept;
}

/**
 * The map at a new size. Everything that still fits stays where it is (the new border edges are the
 * ones that were already at those lines); what falls outside is dropped, and a light whose token
 * was dropped stays as a fixed light. The same map when the size is the same or out of range.
 */
export function resizeMap(map: GridMap, width: number, height: number): GridMap {
  if (!isSide(width) || !isSide(height)) return map;
  if (width === map.width && height === map.height) return map;

  const blank = emptyEdges(width, height);
  const horizontal = blank.horizontal.map((_, index) => {
    const x = index % width;
    const y = Math.floor(index / width);
    return x < map.width && y <= map.height
      ? (map.edges.horizontal[horizontalIndex(map.width, x, y)] as Edge)
      : NO_EDGE;
  });
  const vertical = blank.vertical.map((_, index) => {
    const x = index % (width + 1);
    const y = Math.floor(index / (width + 1));
    return x <= map.width && y < map.height
      ? (map.edges.vertical[verticalIndex(map.width, x, y)] as Edge)
      : NO_EDGE;
  });
  const terrain = Array.from({ length: width * height }, (_, index): Terrain => {
    const x = index % width;
    const y = Math.floor(index / width);
    return x < map.width && y < map.height ? (map.terrain[y * map.width + x] as Terrain) : 'normal';
  });
  const floor = Array.from({ length: width * height }, (_, index): Material | null => {
    const x = index % width;
    const y = Math.floor(index / width);
    return x < map.width && y < map.height
      ? (map.floor[y * map.width + x] as Material | null)
      : null;
  });
  const diagonals = Array.from({ length: width * height }, (_, index): Diagonal => {
    const x = index % width;
    const y = Math.floor(index / width);
    return x < map.width && y < map.height
      ? (map.diagonals[y * map.width + x] as Diagonal)
      : 'none';
  });
  const tokens = map.tokens.filter(
    (token) => token.x + token.size <= width && token.y + token.size <= height,
  );
  const props = map.props?.filter((prop) => {
    const box = propBox(prop);
    return box !== null && box.x + box.width <= width && box.y + box.height <= height;
  });
  const tokenIds = new Set<string | null>(tokens.map((token) => token.id));
  const lights = map.lights
    .filter((light) => light.x < width && light.y < height)
    .map((light) => (tokenIds.has(light.tokenId) ? light : { ...light, tokenId: null }));

  return {
    ...map,
    width,
    height,
    edges: { horizontal, vertical },
    terrain,
    diagonals,
    ...(props && { props }),
    floor,
    zones: keptCells(map.zones, map, width, height),
    ambience: keptCells(map.ambience, map, width, height),
    lights,
    tokens,
  };
}

export const setAmbientLight = (map: GridMap, ambientLight: AmbientLight): GridMap => ({
  ...map,
  ambientLight,
});

export const toggleFog = (map: GridMap): GridMap => ({ ...map, fog: !map.fog });

/** The map showing or hiding its own grid on the table; the same map when it already does. */
export const setGridShown = (map: GridMap, gridShown: boolean): GridMap =>
  map.gridShown === gridShown ? map : { ...map, gridShown };

/** The map showing or hiding its own walls on the table; the same map when it already does. */
export const setWallsShown = (map: GridMap, wallsShown: boolean): GridMap =>
  map.wallsShown === wallsShown ? map : { ...map, wallsShown };

/**
 * The map as the editor draws it: with its grid and walls, which placing walls needs, unless the game
 * master previews the table, which draws them as the table will.
 */
export const asDrawnInEditor = (map: GridMap, preview: boolean): GridMap =>
  preview || (map.gridShown && map.wallsShown)
    ? map
    : { ...map, gridShown: true, wallsShown: true };

/** The map when it is one the rules of the board accept, and the map it came from when it is not. */
function accepted(next: GridMap, from: GridMap): GridMap {
  try {
    assertGridMap(next);
    return next;
  } catch {
    return from;
  }
}

export type ZoneDraft = { id: string; kind: ZoneKind; name: string; cells: readonly number[] };

/** A zone of the painted cells, with no check and no skill; the same map when it would not be valid (no cells, a repeated id…). */
export function createZone(map: GridMap, draft: ZoneDraft): GridMap {
  const zone: Zone = {
    id: draft.id,
    kind: draft.kind,
    name: draft.name,
    dc: null,
    skillId: null,
    cells: [...new Set(draft.cells)].sort((a, b) => a - b),
  };
  return accepted({ ...map, zones: [...map.zones, zone] }, map);
}

function withZone(map: GridMap, id: string, change: (zone: Zone) => Zone | null): GridMap {
  const at = map.zones.findIndex((zone) => zone.id === id);
  if (at === -1) return map;
  const current = map.zones[at] as Zone;
  const changed = change(current);
  if (changed === current) return map;
  const zones = map.zones.slice();
  if (changed === null) zones.splice(at, 1);
  else zones[at] = changed;
  return accepted({ ...map, zones }, map);
}

/** Adds the cells to the zone; the same map when they are all in it already or the zone does not exist. */
export function addZoneCells(map: GridMap, id: string, cells: readonly number[]): GridMap {
  return withZone(map, id, (zone) => {
    const fresh = [...new Set(cells)].filter((cell) => !zone.cells.includes(cell));
    return fresh.length === 0
      ? zone
      : { ...zone, cells: [...zone.cells, ...fresh].sort((a, b) => a - b) };
  });
}

/** Takes the cells out of the zone; a zone left with none is deleted. */
export function removeZoneCells(map: GridMap, id: string, cells: readonly number[]): GridMap {
  return withZone(map, id, (zone) => {
    const gone = new Set(cells);
    if (!zone.cells.some((cell) => gone.has(cell))) return zone;
    const left = zone.cells.filter((cell) => !gone.has(cell));
    return left.length === 0 ? null : { ...zone, cells: left };
  });
}

export type ZonePatch = Partial<Pick<Zone, 'kind' | 'name' | 'dc' | 'skillId'>>;

const unchanged = <T extends object>(current: T, patch: Partial<T>): boolean =>
  (Object.keys(patch) as (keyof T)[]).every((key) => patch[key] === current[key]);

/** Changes the type, name, check or skill of a zone; the same map when nothing differs or the result would not be valid. A zone that stops hiding something loses its clue, which would be told of nothing, and one that stops being a trap loses what it did. */
export function updateZone(map: GridMap, id: string, patch: ZonePatch): GridMap {
  const current = map.zones.find((zone) => zone.id === id);
  if (!current || unchanged(current, patch)) return map;
  return withZone(map, id, (zone) => {
    const { clue, trap, ...rest } = { ...zone, ...patch };
    return {
      ...rest,
      ...(clue && CLUE_ZONE_KINDS.includes(rest.kind) ? { clue } : {}),
      ...(trap && TRAP_ZONE_KINDS.includes(rest.kind) ? { trap } : {}),
    };
  });
}

/** Gives the trap what happens to whoever walks into it, or takes it away with `null` and leaves it to be only noticed; the same map when nothing differs, the zone is not a trap or the result would not be valid. */
export function setZoneTrap(map: GridMap, id: string, trap: Trap | null): GridMap {
  return withZone(map, id, (zone) => {
    if (trap === null) {
      const { trap: _taken, ...rest } = zone;
      return zone.trap === undefined ? zone : rest;
    }
    return sameTrap(zone.trap, trap) ? zone : { ...zone, trap };
  });
}

/** Makes the zone the trap of the SRD: its name, the check to notice it and what happens to whoever walks in. */
export function applySrdTrap(map: GridMap, id: string, srd: SrdTrap): GridMap {
  return withZone(map, id, (zone) =>
    zone.name === srd.name &&
    zone.dc === srd.dc &&
    zone.skillId === srd.skillId &&
    sameTrap(zone.trap, srd.trap)
      ? zone
      : { ...zone, name: srd.name, dc: srd.dc, skillId: srd.skillId, trap: srd.trap },
  );
}

/** Gives the zone its clue, or takes it away with `null`; the same map when nothing differs, the zone hides nothing or the clue would not be valid. */
export function setZoneClue(map: GridMap, id: string, clue: Clue | null): GridMap {
  return withZone(map, id, (zone) => {
    if (clue === null) {
      const { clue: _taken, ...rest } = zone;
      return zone.clue === undefined ? zone : rest;
    }
    return sameClue(zone.clue, clue) ? zone : { ...zone, clue };
  });
}

export function deleteZone(map: GridMap, id: string): GridMap {
  return withZone(map, id, () => null);
}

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

export type PlacementProblem = 'outside' | 'overlap';

/** Why a square of `size` cells with its top left cell at (`x`, `y`) cannot be there, ignoring the token `except`; null when it can. For the screens: the commands themselves answer with the same map. */
export function placementProblem(
  map: GridMap,
  { x, y }: { x: number; y: number },
  size: number,
  except: string | null = null,
): PlacementProblem | null {
  if (!fitsAt(map, size, { x, y })) return 'outside';
  const crowded = map.tokens.some(
    (token) =>
      token.id !== except &&
      x < token.x + token.size &&
      token.x < x + size &&
      y < token.y + token.size &&
      token.y < y + size,
  );
  return crowded ? 'overlap' : null;
}

export type TokenDraft = {
  id: string;
  x: number;
  y: number;
  category: SizeCategory;
  label: string;
  kind: Exclude<TokenKind, 'player'>;
  side: PlaceableSide;
  hidden: boolean;
  monsterId: string | null;
};

/** A token at its top left cell; the same map when it would be outside, on another token, of the party, or not valid. */
export function placeToken(map: GridMap, draft: TokenDraft): GridMap {
  if (!PLACEABLE_SIDES.includes(draft.side)) return map;
  const token: MapToken = { ...draft, size: FOOTPRINT_OF[draft.category], ownerId: null };
  return accepted({ ...map, tokens: [...map.tokens, token] }, map);
}

/** Moves a token, and the light it carries with it. */
export function moveToken(map: GridMap, id: string, to: { x: number; y: number }): GridMap {
  const current = map.tokens.find((token) => token.id === id);
  if (!current || (current.x === to.x && current.y === to.y)) return map;
  return accepted(carry(map, current, { ...current, ...to }), map);
}

/** The map with `current` replaced by `changed`, and the lights it carries standing on its cell. */
const carry = (map: GridMap, current: MapToken, changed: MapToken): GridMap => ({
  ...map,
  tokens: map.tokens.map((token) => (token === current ? changed : token)),
  lights: map.lights.map((light) =>
    light.tokenId === current.id ? { ...light, x: changed.x, y: changed.y } : light,
  ),
});

export type TokenPatch = {
  label?: string;
  side?: TokenSide;
  hidden?: boolean;
  category?: SizeCategory;
};

/** Renames a token, changes its side (never to the party), hides or shows it, or resizes it from its top left cell; the same map when nothing differs or the result would not fit. */
export function updateToken(map: GridMap, id: string, patch: TokenPatch): GridMap {
  const current = map.tokens.find((token) => token.id === id);
  if (!current || unchanged(current, patch) || patch.side === 'party') return map;
  const size = patch.category === undefined ? current.size : FOOTPRINT_OF[patch.category];
  return accepted(carry(map, current, { ...current, ...patch, size }), map);
}

/** Takes the token off the map; a light it carried stays at the token's cell as a fixed light. */
export function deleteToken(map: GridMap, id: string): GridMap {
  const current = map.tokens.find((token) => token.id === id);
  if (!current) return map;
  return accepted(
    {
      ...map,
      tokens: map.tokens.filter((token) => token !== current),
      lights: map.lights.map((light) =>
        light.tokenId === id ? { ...light, x: current.x, y: current.y, tokenId: null } : light,
      ),
    },
    map,
  );
}

const sameGrid = (a: GridMap['grid'], b: GridMap['grid']): boolean =>
  a.cellPx === b.cellPx && a.offsetX === b.offsetX && a.offsetY === b.offsetY;

/** The picture under the grid, with the grid placed on it; the same map when the id is not a stored file's or the grid is not valid. */
export function setBackground(map: GridMap, assetId: string, grid: GridMap['grid']): GridMap {
  const current = map.background;
  if (current?.assetId === assetId && sameGrid(map.grid, grid)) return map;
  return accepted({ ...map, background: { assetId }, grid }, map);
}

/** The map with no picture under the grid; the grid stays as it is. */
export const clearBackground = (map: GridMap): GridMap =>
  map.background === null ? map : { ...map, background: null };

/** Places the grid on the picture; the same map when it is already there or the grid is not valid. */
export function setGrid(map: GridMap, grid: GridMap['grid']): GridMap {
  if (sameGrid(map.grid, grid)) return map;
  return accepted({ ...map, grid }, map);
}

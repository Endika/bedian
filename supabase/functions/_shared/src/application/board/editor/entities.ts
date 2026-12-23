// Generated from src/application/board/editor/entities.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Cell } from '../../../domain/board/edges.ts';
import { footprintCells } from '../../../domain/board/footprint.ts';
import type {
  AmbientLight,
  FlickerKind,
  GridMap,
  Light,
  MapToken,
  PlacedProp,
  SizeCategory,
  TokenSide,
  Zone,
  ZoneKind,
} from '../../../domain/board/GridMap.ts';
import { lightCell } from '../../../domain/board/lights.ts';
import { type PropDefinition, propById } from '../../../domain/board/propCatalog.ts';
import { propCells, propsOf } from '../../../domain/board/props.ts';
import {
  DEFAULT_DISTANCE_UNIT,
  type DistanceUnit,
  distanceAmount,
  distanceUnitWord,
} from '../../../domain/campaign/distanceUnit.ts';

/** The map editor lives outside any campaign, so it counts distances in the default unit. */
export const EDITOR_DISTANCE_UNIT = DEFAULT_DISTANCE_UNIT;

/** What the editor has picked: a zone, a light, a token or a prop, by its id. */
export type Selection = { type: 'zone' | 'light' | 'token' | 'prop'; id: string };

export const sameSelection = (a: Selection | null, b: Selection | null): boolean =>
  a === null || b === null ? a === b : a.type === b.type && a.id === b.id;

/** Whether what is selected is still on the map. */
export function selectionExists(map: GridMap, selection: Selection): boolean {
  switch (selection.type) {
    case 'zone':
      return map.zones.some((zone) => zone.id === selection.id);
    case 'light':
      return map.lights.some((light) => light.id === selection.id);
    case 'prop':
      return propsOf(map).some((prop) => prop.id === selection.id);
    default:
      return map.tokens.some((token) => token.id === selection.id);
  }
}

/** A cell of what is picked that is worth bringing into view: the piece's own, or the first of a zone. */
export function anchorOf(map: GridMap, { type, id }: Selection): Cell {
  if (type === 'light') return lightCell(map, map.lights.find((l) => l.id === id) as Light);
  if (type === 'zone') {
    const [first] = (map.zones.find((z) => z.id === id) as Zone).cells as [number];
    return { x: first % map.width, y: Math.floor(first / map.width) };
  }
  const piece = (type === 'token' ? map.tokens : propsOf(map)).find((p) => p.id === id);
  const { x, y } = piece as MapToken | PlacedProp;
  return { x, y };
}

/** Whether the selection is a zone that the map `before` a stroke did not have: the stroke made it. */
export const isNewZone = (before: GridMap, selection: Selection | null): boolean =>
  selection?.type === 'zone' && !selectionExists(before, selection);

/**
 * Everything on a cell, the topmost first, in the order the canvas paints from the top down: the
 * lights (a light carried by a token stands on the token's cell), then the tokens, then the props,
 * then the zones.
 */
export function entitiesAt(map: GridMap, cell: Cell): Selection[] {
  const found: Selection[] = [];
  for (const light of map.lights) {
    const at = lightCell(map, light);
    if (at.x === cell.x && at.y === cell.y) found.push({ type: 'light', id: light.id });
  }
  for (const token of map.tokens) {
    if (footprintCells(token).some(({ x, y }) => x === cell.x && y === cell.y)) {
      found.push({ type: 'token', id: token.id });
    }
  }
  for (const prop of propsOf(map)) {
    if (propCells(prop).some(({ x, y }) => x === cell.x && y === cell.y)) {
      found.push({ type: 'prop', id: prop.id });
    }
  }
  const index = cell.y * map.width + cell.x;
  for (const zone of map.zones) {
    if (zone.cells.includes(index)) found.push({ type: 'zone', id: zone.id });
  }
  return found;
}

/** `next`: the thing below the one already picked, so that stacked things can all be reached; `keep`: the one already picked while it is there. Either way, the topmost when nothing there is picked. */
export type PickMode = 'next' | 'keep';

/** What a touch of a cell picks; null when the cell is empty. */
export function pickAt(
  map: GridMap,
  cell: Cell,
  current: Selection | null,
  mode?: PickMode,
): Selection | null {
  const found = entitiesAt(map, cell);
  const at = found.findIndex((entity) => sameSelection(entity, current));
  if (at === -1) return found[0] ?? null;
  return found[mode === 'keep' ? at : (at + 1) % found.length] as Selection;
}

export const ZONE_KIND_LABELS: Readonly<Record<ZoneKind, string>> = {
  trap: 'Trampa',
  secret: 'Secreto',
  trigger: 'Desencadenante',
  area: 'Área',
};

/** What each ambient light is called, and what it means for sight at the table. */
export const AMBIENT_LIGHT_LABELS: Readonly<
  Record<AmbientLight, { label: string; detail: string }>
> = {
  dark: { label: 'Oscuridad', detail: 'solo se ve con luces' },
  dim: { label: 'Penumbra', detail: 'se ve lo que hay a la vista' },
  bright: { label: 'Luz plena', detail: 'todo iluminado' },
};

export const ZONE_KINDS = Object.keys(ZONE_KIND_LABELS) as ZoneKind[];

export const SIDE_LABELS: Readonly<Record<TokenSide, string>> = {
  party: 'Del grupo',
  foe: 'Hostil',
  neutral: 'Neutral',
  ambient: 'Escenario',
};

/** The sides the editor places; the party arrives when the game starts. */
export const PLACEABLE_SIDES = ['foe', 'neutral', 'ambient'] as const;
export type PlaceableSide = (typeof PLACEABLE_SIDES)[number];

export const CATEGORY_LABELS: Readonly<Record<SizeCategory, string>> = {
  tiny: 'Diminuto',
  small: 'Pequeño',
  medium: 'Mediano',
  large: 'Grande',
  huge: 'Enorme',
  gargantuan: 'Gargantuesco',
};

export const FLICKER_LABELS: Readonly<Record<FlickerKind, string>> = {
  none: 'Fija',
  torch: 'Antorcha',
  magic: 'Mágica',
};

export type LightPreset = {
  id: string;
  label: string;
  brightFeet: number;
  dimFeet: number;
  color: string;
  flicker: FlickerKind;
};

/** A preset as its button says it: «Antorcha 6/6 m». */
export const lightPresetText = (preset: LightPreset, unit: DistanceUnit): string =>
  `${preset.label} ${distanceAmount(preset.brightFeet, unit)}/${distanceAmount(preset.dimFeet, unit)} ${distanceUnitWord(unit)}`;

/** The SRD lights: a torch and a lantern shed bright and dim light, as do a candle and the spell Light. */
export const LIGHT_PRESETS: readonly LightPreset[] = [
  {
    id: 'torch',
    label: 'Antorcha',
    brightFeet: 20,
    dimFeet: 20,
    color: '#ffb347',
    flicker: 'torch',
  },
  {
    id: 'lantern',
    label: 'Linterna',
    brightFeet: 30,
    dimFeet: 30,
    color: '#ffd27a',
    flicker: 'none',
  },
  { id: 'candle', label: 'Vela', brightFeet: 5, dimFeet: 5, color: '#ffe08a', flicker: 'torch' },
  {
    id: 'light-spell',
    label: 'Luz',
    brightFeet: 20,
    dimFeet: 20,
    color: '#bfe3ff',
    flicker: 'magic',
  },
];

/** «Puerta secreta 2»: `label` with the next number free among the names of the zones. */
export function nextNumberedZoneName(map: GridMap, label: string): string {
  const taken = new Set(map.zones.map((zone) => zone.name));
  for (let n = 1; ; n++) {
    const name = `${label} ${n}`;
    if (!taken.has(name)) return name;
  }
}

/** «Trampa 2»: the label of the kind with the next number free among the zones. */
export const nextZoneName = (map: GridMap, kind: ZoneKind): string =>
  nextNumberedZoneName(map, ZONE_KIND_LABELS[kind]);

const propNameOf = (map: GridMap, id: string): string => {
  const placed = propsOf(map).find((prop) => prop.id === id);
  return placed ? (propById(placed.propId) as PropDefinition).name : '';
};

/** What the selection is called: the name of a zone, the label of a token, the name of a prop, «Luz» for a light. */
export function selectionName(map: GridMap, selection: Selection): string {
  switch (selection.type) {
    case 'zone':
      return map.zones.find((zone) => zone.id === selection.id)?.name ?? '';
    case 'light':
      return 'Luz';
    case 'prop':
      return propNameOf(map, selection.id);
    default:
      return map.tokens.find((token) => token.id === selection.id)?.label ?? '';
  }
}

/** What was picked, for the one who cannot see the canvas. */
export function pickedMessage(map: GridMap, selection: Selection): string {
  const name = selectionName(map, selection);
  switch (selection.type) {
    case 'zone':
      return `Se ha elegido la zona «${name}».`;
    case 'light':
      return 'Se ha elegido la luz.';
    case 'prop':
      return `Se ha elegido el objeto «${name}».`;
    default:
      return `Se ha elegido la ficha «${name}».`;
  }
}

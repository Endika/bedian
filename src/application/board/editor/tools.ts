import { type EdgeAddress, NO_EDGE } from '../../../domain/board/edges';
import { fitsAt } from '../../../domain/board/footprint';
import {
  type AmbienceKind,
  type DoorState,
  type Edge,
  FOOTPRINT_OF,
  type GridMap,
  type Light,
  type MapToken,
  type PlacedProp,
  type PropRotation,
  type SizeCategory,
  type Terrain,
  type ZoneKind,
} from '../../../domain/board/GridMap';
import { type PropDefinition, propById } from '../../../domain/board/propCatalog';
import { type PropProblem, propPlacementProblem, propsOf } from '../../../domain/board/props';
import { brushCells, eraseAmbience, paintAmbience } from '../ambience/AmbienceLayer';
import { deleteLight, moveLight, placeLight } from './commands/lights';
import { type Brush, paintEdge, paintTerrain } from './commands/paint';
import { deleteProp, moveProp, nextRotation, placeProp, rotateProp } from './commands/props';
import { deleteToken, moveToken, placementProblem, placeToken } from './commands/tokens';
import { addZoneCells, createZone, deleteZone, removeZoneCells } from './commands/zones';
import {
  CATEGORY_LABELS,
  entitiesAt,
  LIGHT_PRESETS,
  nextZoneName,
  type PickMode,
  type PlaceableSide,
  pickAt,
  pickedMessage,
  type Selection,
} from './entities';
import { type FloorChoice, fillFloor, paintFloor } from './floor';
import type { HeldProp } from './propPicker';
import type { ShapeOptions } from './shapes';

export type ToolId =
  | 'select'
  | 'wall'
  | 'door'
  | 'window'
  | 'secretDoor'
  | 'shape'
  | 'eraser'
  | 'terrain'
  | 'floor'
  | 'zone'
  | 'light'
  | 'token'
  | 'prop'
  | 'ambience';

/** Where the next token comes from: a monster of the compendium or a generic piece with a name of the person's choosing. */
export type TokenSettings = {
  source: 'generic' | 'compendium';
  name: string;
  category: SizeCategory;
  side: PlaceableSide;
  hidden: boolean;
  /** The monster picked from the compendium; null for a generic piece. */
  monsterId: string | null;
};

/** The prop in hand: a catalogue id, or null with nothing in hand, and the turn it is placed at. */
export type PropSettings = { propId: string | null; rotation: PropRotation };

export type ToolSettings = ShapeOptions & {
  tool: ToolId;
  doorState: DoorState;
  terrain: Terrain;
  /** The material the floor tool lays: none takes the material away, back to the plain ground. */
  material: FloorChoice;
  /** Whether the floor tool paints cell by cell under the brush or fills the whole area that joins the cell. */
  floorMode: 'brush' | 'fill';
  brush: Brush;
  zoneKind: ZoneKind;
  /** Whether the zone tool adds cells to the selected zone or takes them away. */
  zoneMode: 'paint' | 'erase';
  ambienceKind: AmbienceKind;
  /** 1 to 3. */
  ambienceIntensity: number;
  ambienceMode: 'paint' | 'erase';
  presetId: string;
  token: TokenSettings;
  prop: PropSettings;
};

export const DEFAULT_SETTINGS: ToolSettings = {
  tool: 'wall',
  doorState: 'closed',
  terrain: 'difficult',
  material: 'stone',
  floorMode: 'brush',
  brush: 1,
  zoneKind: 'trap',
  zoneMode: 'paint',
  ambienceKind: 'water',
  ambienceIntensity: 2,
  ambienceMode: 'paint',
  presetId: 'torch',
  shape: 'line',
  shapeEdge: 'wall',
  smooth: true,
  arcFrom: 0,
  arcTo: 90,
  diagonal: 'backslash',
  token: {
    source: 'generic',
    name: '',
    category: 'medium',
    side: 'foe',
    hidden: false,
    monsterId: null,
  },
  prop: { propId: null, rotation: 0 },
};

export const TOOL_LABELS: Readonly<Record<ToolId, string>> = {
  select: 'Elegir',
  wall: 'Muro',
  door: 'Puerta',
  window: 'Ventana',
  secretDoor: 'Puerta secreta',
  shape: 'Formas',
  eraser: 'Goma',
  terrain: 'Terreno',
  floor: 'Suelo',
  zone: 'Zona',
  light: 'Luz',
  token: 'Ficha',
  prop: 'Objetos',
  ambience: 'Ambiente',
};

/** The tools of the rail, in the order they are laid out and listed in the help. */
export const TOOL_ORDER: readonly ToolId[] = [
  'select',
  'wall',
  'door',
  'window',
  'secretDoor',
  'shape',
  'eraser',
  'terrain',
  'floor',
  'zone',
  'ambience',
  'light',
  'token',
  'prop',
];

/** The rail splits its tools by what they do: choose, trace edges, paint cells, put things. */
export const TOOL_GROUPS: readonly { label: string; tools: readonly ToolId[] }[] = [
  { label: 'Elegir', tools: ['select'] },
  { label: 'Trazar', tools: ['wall', 'door', 'window', 'secretDoor', 'shape', 'eraser'] },
  { label: 'Pintar', tools: ['terrain', 'floor', 'zone', 'ambience'] },
  { label: 'Poner', tools: ['light', 'token', 'prop'] },
];

export const DOOR_STATE_LABELS: Readonly<Record<DoorState, string>> = {
  closed: 'Cerrada',
  open: 'Abierta',
  locked: 'Con llave',
};

export const TERRAIN_LABELS: Readonly<Record<Terrain, string>> = {
  normal: 'Normal',
  difficult: 'Difícil',
  water: 'Agua',
  impassable: 'Intransitable',
};

const EDGE_TOOLS: readonly ToolId[] = ['wall', 'door', 'window', 'secretDoor', 'eraser'];

export const isEdgeTool = (tool: ToolId): boolean => EDGE_TOOLS.includes(tool);

/** The tools that work on whole things instead of on edges, terrain or shapes. */
export const isEntityTool = (tool: ToolId): boolean =>
  tool !== 'terrain' &&
  tool !== 'floor' &&
  tool !== 'ambience' &&
  tool !== 'shape' &&
  !isEdgeTool(tool);

/** The edge an edge tool lays down (nothing, for the eraser). */
export function edgeOfTool({ tool, doorState }: ToolSettings): Edge {
  switch (tool) {
    case 'wall':
      return { kind: 'wall' };
    case 'window':
      return { kind: 'window' };
    case 'door':
      return { kind: 'door', state: doorState };
    case 'secretDoor':
      return { kind: 'secretDoor', state: doorState };
    default:
      return NO_EDGE;
  }
}

export const paintEdgeWith = (map: GridMap, settings: ToolSettings, at: EdgeAddress): GridMap =>
  paintEdge(map, at, edgeOfTool(settings));

export const paintTerrainWith = (
  map: GridMap,
  settings: ToolSettings,
  cell: { x: number; y: number },
): GridMap => paintTerrain(map, cell, settings.terrain, settings.brush);

/** Paints or erases ambience on the cells under the brush, as the settings say. */
export const paintAmbienceWith = (
  map: GridMap,
  settings: ToolSettings,
  cell: { x: number; y: number },
): GridMap => {
  const cells = brushCells(map, cell, settings.brush);
  return settings.ambienceMode === 'erase'
    ? eraseAmbience(map, cells, settings.ambienceKind)
    : paintAmbience(map, cells, settings.ambienceKind, settings.ambienceIntensity);
};

/** Lays the material of the settings: under the brush, or over the whole area that joins the cell. */
const paintFloorWith = (
  map: GridMap,
  settings: ToolSettings,
  cell: { x: number; y: number },
): GridMap =>
  settings.floorMode === 'fill'
    ? fillFloor(map, cell, settings.material)
    : paintFloor(map, cell, settings.material, settings.brush);

/** Whether a stroke of the tool goes on painting as the pointer moves: a fill is one touch, not a drag. */
export const paintsAlongStroke = ({ tool, floorMode }: ToolSettings): boolean =>
  !(tool === 'floor' && floorMode === 'fill');

/** What the tools that paint cells do on one: terrain, floor or ambience. */
export function paintCellWith(
  map: GridMap,
  settings: ToolSettings,
  cell: { x: number; y: number },
): GridMap {
  switch (settings.tool) {
    case 'ambience':
      return paintAmbienceWith(map, settings, cell);
    case 'floor':
      return paintFloorWith(map, settings, cell);
    default:
      return paintTerrainWith(map, settings, cell);
  }
}

export type ToolOutcome = { map: GridMap; selection: Selection | null; message: string };

const SIZE_OF_CATEGORY = (category: SizeCategory): string =>
  CATEGORY_LABELS[category].toLowerCase();

const PROBLEM_WORDS = {
  outside: 'se sale del plano',
  overlap: 'ya hay otra ficha',
} as const;

/** The reason, for people, why a token cannot go where it was asked to. */
export const placementMessage = (problem: keyof typeof PROBLEM_WORDS): string =>
  `Ahí no cabe: ${PROBLEM_WORDS[problem]}.`;

export const NAMELESS_TOKEN_MESSAGE =
  'Elige un monstruo del bestiario o escribe el nombre de una ficha genérica.';

function placeZoneCell(
  map: GridMap,
  settings: ToolSettings,
  cell: { x: number; y: number },
  selection: Selection | null,
  newId: () => string,
): ToolOutcome {
  const index = cell.y * map.width + cell.x;
  const zone =
    selection?.type === 'zone' ? map.zones.find((z) => z.id === selection.id) : undefined;
  if (settings.zoneMode === 'erase') {
    if (!zone) {
      return { map, selection, message: 'Elige una zona para quitarle casillas.' };
    }
    const next = removeZoneCells(map, zone.id, [index]);
    const gone = !next.zones.some((z) => z.id === zone.id);
    return {
      map: next,
      selection: gone ? null : selection,
      message: gone
        ? `Se ha borrado la zona «${zone.name}»: se quedó sin casillas.`
        : `Casilla quitada de «${zone.name}».`,
    };
  }
  if (zone) {
    const next = addZoneCells(map, zone.id, [index]);
    return { map: next, selection, message: `Casilla añadida a «${zone.name}».` };
  }
  const name = nextZoneName(map, settings.zoneKind);
  const id = newId();
  const next = createZone(map, { id, kind: settings.zoneKind, name, cells: [index] });
  return { map: next, selection: { type: 'zone', id }, message: `Zona «${name}» creada.` };
}

const PROP_PROBLEM_WORDS: Readonly<Record<PropProblem, string>> = {
  unknown: 'ese objeto no existe',
  out_of_bounds: 'se sale del plano',
  overlap: 'ya hay otro objeto',
  too_many: 'el mapa ya tiene el máximo de objetos',
};

/** The reason, for people, why a prop cannot lie where it was asked to. */
export const propProblemMessage = (problem: PropProblem): string =>
  `Ahí no cabe: ${PROP_PROBLEM_WORDS[problem]}.`;

export const EMPTY_HAND_MESSAGE = 'Elige un objeto del catálogo o toca uno ya puesto.';

/** A touch with the prop tool: it picks the prop that is there, or places the one in hand with its top left cell on the cell. */
function touchWithProp(
  map: GridMap,
  hand: PropSettings,
  cell: { x: number; y: number },
  here: readonly Selection[],
  selection: Selection | null,
  newId: () => string,
): ToolOutcome {
  const placed = here.find((entity) => entity.type === 'prop');
  if (placed) return { map, selection: placed, message: 'Objeto elegido.' };
  if (hand.propId === null) return { map, selection, message: EMPTY_HAND_MESSAGE };
  const problem = propPlacementProblem(map, {
    propId: hand.propId,
    ...cell,
    rotation: hand.rotation,
  });
  if (problem) return { map, selection, message: propProblemMessage(problem) };
  const id = newId();
  const next = placeProp(map, hand.propId, cell, hand.rotation, () => id);
  const { name } = propById(hand.propId) as PropDefinition;
  return {
    map: next,
    selection: { type: 'prop', id },
    message: `Se ha puesto «${name}» en la casilla.`,
  };
}

/**
 * What one touch of the cell does with the active tool: the selection tool picks what is there; the
 * zone tool paints or erases the selected zone, starting a new one when none is selected; the light
 * and token tools pick what is there or, on an empty cell, place their piece and pick it.
 */
export function applyToolAt(
  map: GridMap,
  settings: ToolSettings,
  cell: { x: number; y: number },
  selection: Selection | null,
  newId: () => string,
  mode?: PickMode,
): ToolOutcome {
  const { tool } = settings;
  if (tool === 'select') {
    const picked = pickAt(map, cell, selection, mode);
    return {
      map,
      selection: picked,
      message: picked ? pickedMessage(map, picked) : 'No hay nada en esa casilla.',
    };
  }
  if (tool === 'zone') return placeZoneCell(map, settings, cell, selection, newId);

  const here = entitiesAt(map, cell);
  if (tool === 'light') {
    const light = here.find((entity) => entity.type === 'light');
    if (light) return { map, selection: light, message: 'Luz elegida.' };
    const preset = LIGHT_PRESETS.find((p) => p.id === settings.presetId) ?? LIGHT_PRESETS[0];
    const { id: _id, label, ...shape } = preset as (typeof LIGHT_PRESETS)[number];
    const id = newId();
    const next = placeLight(map, { id, ...cell, ...shape });
    return {
      map: next,
      selection: { type: 'light', id },
      message: `Se ha puesto «${label}» en la casilla.`,
    };
  }

  if (tool === 'prop') return touchWithProp(map, settings.prop, cell, here, selection, newId);

  const token = here.find((entity) => entity.type === 'token');
  if (token) return { map, selection: token, message: 'Ficha elegida.' };
  const { name, category, side, hidden, source, monsterId } = settings.token;
  if (name.trim() === '') return { map, selection, message: NAMELESS_TOKEN_MESSAGE };
  const problem = placementProblem(map, cell, FOOTPRINT_OF[category]);
  if (problem) return { map, selection, message: placementMessage(problem) };
  const id = newId();
  const next = placeToken(map, {
    id,
    ...cell,
    category,
    label: name,
    kind: source === 'compendium' ? 'monster' : 'npc',
    side,
    hidden,
    monsterId: source === 'compendium' ? monsterId : null,
  });
  if (next === map) {
    return { map, selection, message: 'Esa ficha no es válida: revisa su nombre.' };
  }
  return {
    map: next,
    selection: { type: 'token', id },
    message: `Se ha puesto «${name}», ${SIZE_OF_CATEGORY(category)}, en la casilla.`,
  };
}

/** The map without what is selected. */
export function removeSelection(map: GridMap, selection: Selection): GridMap {
  switch (selection.type) {
    case 'zone':
      return deleteZone(map, selection.id);
    case 'light':
      return deleteLight(map, selection.id);
    case 'prop':
      return deleteProp(map, selection.id);
    default:
      return deleteToken(map, selection.id);
  }
}

/** The selection moved so that its top left cell is `to`; zones do not move, and a token or a prop that does not fit stays. */
export function moveSelection(
  map: GridMap,
  selection: Selection,
  to: { x: number; y: number },
): GridMap {
  if (selection.type === 'token') return moveToken(map, selection.id, to);
  if (selection.type === 'light') return moveLight(map, selection.id, to);
  if (selection.type === 'prop') return moveProp(map, selection.id, to);
  return map;
}

/** Why the selection cannot be where it was asked to go, for the person who tried. */
export function moveBlockedMessage(
  map: GridMap,
  selection: Selection,
  to: { x: number; y: number },
): string {
  if (selection.type === 'token') {
    const token = map.tokens.find((t) => t.id === selection.id) as MapToken;
    const problem = placementProblem(map, to, token.size, token.id);
    return problem ? placementMessage(problem) : '';
  }
  if (selection.type === 'prop') {
    const prop = propsOf(map).find((p) => p.id === selection.id) as PlacedProp;
    const problem = propPlacementProblem(map, { ...prop, ...to }, prop.id);
    return problem ? propProblemMessage(problem) : '';
  }
  const light = map.lights.find((l) => l.id === selection.id) as Light;
  if (light.x === to.x && light.y === to.y) return '';
  if (light.tokenId !== null) return 'Esa luz va con su ficha: mueve la ficha.';
  return fitsAt(map, 1, to) ? 'Ahí ya hay otra luz.' : placementMessage('outside');
}

/** Whether a touch on a piece of the map picks it up to be dragged: with the select tool, or the prop tool with nothing in hand. */
export const dragsPieces = ({ tool, prop }: ToolSettings): boolean =>
  tool === 'select' || (tool === 'prop' && prop.propId === null);

/** The prop the prop tool has in hand, or null when another tool is in hand or the hand is empty. */
export const heldProp = ({ tool, prop }: ToolSettings): HeldProp | null =>
  tool === 'prop' && prop.propId !== null ? { propId: prop.propId, rotation: prop.rotation } : null;

const turnedText = (rotation: PropRotation): string => `${rotation}°`;

export type TurnOutcome = { map: GridMap; settings: ToolSettings; message: string } | null;

/**
 * What the turn key does: it turns the prop in hand when there is one, or else the prop that is
 * selected; null when neither is there to turn.
 */
export function turnProp(
  map: GridMap,
  settings: ToolSettings,
  selection: Selection | null,
): TurnOutcome {
  if (settings.tool === 'prop' && settings.prop.propId !== null) {
    const rotation = nextRotation(settings.prop.rotation);
    return {
      map,
      settings: { ...settings, prop: { ...settings.prop, rotation } },
      message: `Objeto en la mano girado a ${turnedText(rotation)}.`,
    };
  }
  if (selection?.type !== 'prop') return null;
  const turned = rotateProp(map, selection.id);
  const placed = propsOf(map).find((prop) => prop.id === selection.id) as PlacedProp;
  const { name } = propById(placed.propId) as PropDefinition;
  return {
    map: turned,
    settings,
    message:
      turned === map
        ? `«${name}» no cabe girado.`
        : `«${name}» girado a ${turnedText(nextRotation(placed.rotation))}.`,
  };
}

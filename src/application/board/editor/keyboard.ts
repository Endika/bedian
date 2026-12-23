import {
  type Cell,
  type EdgeAddress,
  horizontalIndex,
  verticalIndex,
} from '../../../domain/board/edges';
import type { GridMap, Light, MapToken, PlacedProp } from '../../../domain/board/GridMap';
import { propsOf } from '../../../domain/board/props';
import { AMBIENCE_LABELS, INTENSITY_LABELS } from '../ambience/AmbienceLayer';
import { describeCell } from './describeMap';
import { EDITOR_DISTANCE_UNIT, type Selection, selectionExists, selectionName } from './entities';
import { MATERIAL_LABELS } from './floor';
import {
  applyToolAt,
  isEdgeTool,
  isEntityTool,
  moveBlockedMessage,
  moveSelection,
  paintCellWith,
  paintEdgeWith,
  removeSelection,
  TERRAIN_LABELS,
  TOOL_LABELS,
  type ToolId,
  type ToolSettings,
  turnProp,
} from './tools';

export type KeyInput = { key: string; shift: boolean; ctrl: boolean };

export type EditorState = {
  map: GridMap;
  cursor: Cell;
  settings: ToolSettings;
  selection: Selection | null;
};

/**
 * `handled` says whether the key meant something to the editor, so the browser must not act on it too;
 * a handled key always comes with what to tell people who cannot see the canvas.
 */
export type KeyOutcome = EditorState &
  ({ handled: false; message: null } | { handled: true; message: string });

type Side = 'north' | 'east' | 'south' | 'west';

const ARROWS: Readonly<Record<string, { dx: number; dy: number; side: Side }>> = {
  ArrowUp: { dx: 0, dy: -1, side: 'north' },
  ArrowRight: { dx: 1, dy: 0, side: 'east' },
  ArrowDown: { dx: 0, dy: 1, side: 'south' },
  ArrowLeft: { dx: -1, dy: 0, side: 'west' },
};

const SIDE_NAMES: Readonly<Record<Side, string>> = {
  north: 'norte',
  east: 'este',
  south: 'sur',
  west: 'oeste',
};

/** Letters that choose a tool, as the page documents them. */
export const TOOL_KEYS: Readonly<Record<string, ToolId>> = {
  e: 'select',
  z: 'zone',
  l: 'light',
  f: 'token',
  j: 'prop',
  m: 'wall',
  p: 'door',
  v: 'window',
  s: 'secretDoor',
  o: 'shape',
  g: 'eraser',
  t: 'terrain',
  u: 'floor',
  a: 'ambience',
};

export const BRUSH_KEY = 'b';

/** Turns the prop in hand, or the prop that is selected, a quarter turn. */
const TURN_KEY = 'r';

/** What a tool that paints cells paints, for the message when an arrow is pressed with Shift. */
const PAINTED_THING = {
  terrain: 'el terreno',
  floor: 'el suelo',
  ambience: 'el ambiente',
} as const;

/** The border of a cell on one of its sides. */
export function sideAddress(width: number, cell: Cell, side: Side): EdgeAddress {
  switch (side) {
    case 'north':
      return { axis: 'horizontal', index: horizontalIndex(width, cell.x, cell.y) };
    case 'south':
      return { axis: 'horizontal', index: horizontalIndex(width, cell.x, cell.y + 1) };
    case 'west':
      return { axis: 'vertical', index: verticalIndex(width, cell.x, cell.y) };
    default:
      return { axis: 'vertical', index: verticalIndex(width, cell.x + 1, cell.y) };
  }
}

export const SHAPE_KEYBOARD_MESSAGE =
  'Las formas se trazan arrastrando sobre el plano; con el teclado, usa muros y Mayús con una flecha.';

const place = (cell: Cell): string => `columna ${cell.x + 1}, fila ${cell.y + 1}`;

export type Shortcut = 'undo' | 'redo';

/** Ctrl+Z undoes; Ctrl+Y and Ctrl+Shift+Z redo. */
export function shortcutOf({ key, shift, ctrl }: KeyInput): Shortcut | null {
  if (!ctrl) return null;
  const letter = key.toLowerCase();
  if (letter === 'z') return shift ? 'redo' : 'undo';
  return letter === 'y' ? 'redo' : null;
}

type Idle = EditorState & { handled: false; message: null };
type Arrow = (typeof ARROWS)[string];

const say = (idle: Idle, message: string): KeyOutcome => ({ ...idle, handled: true, message });

/** A change of the map, or the words for one that leaves it as it was. */
const changed = (idle: Idle, map: GridMap, where: string, done: string): KeyOutcome =>
  say({ ...idle, map }, map === idle.map ? `Ya estaba así: ${where}.` : done);

function moveCursor(idle: Idle, { dx, dy }: Arrow): KeyOutcome {
  const { map } = idle;
  const cursor = {
    x: Math.min(Math.max(idle.cursor.x + dx, 0), map.width - 1),
    y: Math.min(Math.max(idle.cursor.y + dy, 0), map.height - 1),
  };
  return say({ ...idle, cursor }, describeCell(map, cursor, EDITOR_DISTANCE_UNIT));
}

function pressShiftArrow(idle: Idle, arrow: Arrow): KeyOutcome {
  const { map, cursor, settings } = idle;
  const { tool } = settings;
  if (tool === 'terrain' || tool === 'floor' || tool === 'ambience') {
    return say(idle, `Con ${PAINTED_THING[tool]}, pinta con Espacio o Intro.`);
  }
  if (isEntityTool(tool)) return nudge(idle, arrow);
  const next = paintEdgeWith(map, settings, sideAddress(map.width, cursor, arrow.side));
  const target = `${SIDE_NAMES[arrow.side]} de la ${place(cursor)}`;
  return changed(
    idle,
    next,
    `lado ${target}`,
    tool === 'eraser' ? `Lado ${target} despejado.` : `${TOOL_LABELS[tool]} en el lado ${target}.`,
  );
}

/** What has been painted, without the cell. */
function paintedWith(settings: ToolSettings): string {
  if (settings.tool === 'ambience') {
    const label = AMBIENCE_LABELS[settings.ambienceKind];
    return settings.ambienceMode === 'erase'
      ? `Se quita ${label.toLowerCase()} de`
      : `${label} (${(INTENSITY_LABELS[settings.ambienceIntensity] as string).toLowerCase()}) en`;
  }
  if (settings.tool === 'floor') {
    const { material } = settings;
    const label = material === null ? 'sin material' : MATERIAL_LABELS[material].toLowerCase();
    return `${settings.floorMode === 'fill' ? 'Zona rellenada' : 'Suelo'} (${label}) en`;
  }
  return `Terreno ${TERRAIN_LABELS[settings.terrain].toLowerCase()} en`;
}

/** Space or Enter: the active tool on the cursor cell. */
function applyTool(idle: Idle, newId: () => string): KeyOutcome {
  const { map, cursor, settings, selection } = idle;
  if (isEdgeTool(settings.tool)) {
    return say(idle, 'Con muros y puertas, usa Mayús y una flecha para elegir el lado.');
  }
  if (isEntityTool(settings.tool)) {
    return { ...idle, ...applyToolAt(map, settings, cursor, selection, newId), handled: true };
  }
  const where = place(cursor);
  const next = paintCellWith(map, settings, cursor);
  return changed(idle, next, where, `${paintedWith(settings)} la ${where}.`);
}

function deleteSelection(idle: Idle): KeyOutcome {
  const { map, selection } = idle;
  if (!selection) return say(idle, 'No hay nada elegido que borrar.');
  return say(
    { ...idle, map: removeSelection(map, selection), selection: null },
    `Se ha borrado «${selectionName(map, selection)}»; Ctrl+Z lo devuelve.`,
  );
}

function pressLetter(idle: Idle, letter: string): KeyOutcome {
  const { map, settings, selection } = idle;
  if (letter === TURN_KEY) {
    const turned = turnProp(map, settings, selection);
    if (turned) return { ...idle, ...turned, handled: true };
  }
  const tool = TOOL_KEYS[letter];
  if (tool) {
    return say({ ...idle, settings: { ...settings, tool } }, `Herramienta: ${TOOL_LABELS[tool]}.`);
  }
  if (letter === BRUSH_KEY) {
    const brush = settings.brush === 1 ? 3 : 1;
    return say({ ...idle, settings: { ...settings, brush } }, `Pincel de ${brush} por ${brush}.`);
  }
  return idle;
}

/**
 * What a key does on the canvas: arrows move the cursor cell, Shift+arrow puts the active edge tool on
 * that side of the cursor cell (or moves the selected token, light or prop one cell), Space or Enter uses the
 * active tool on the cursor cell, Delete removes the selection and Escape drops it, the letters of
 * `TOOL_KEYS` choose a tool and B switches the terrain brush between 1 and 3 cells.
 */
export function pressKey(state: EditorState, input: KeyInput, newId: () => string): KeyOutcome {
  const { map, settings } = state;
  const idle: Idle = {
    ...state,
    cursor: {
      x: Math.min(state.cursor.x, map.width - 1),
      y: Math.min(state.cursor.y, map.height - 1),
    },
    selection: state.selection && selectionExists(map, state.selection) ? state.selection : null,
    message: null,
    handled: false,
  };
  if (input.ctrl) return idle;

  const arrow = ARROWS[input.key];
  if (arrow && !input.shift) return moveCursor(idle, arrow);
  const uses = input.key === ' ' || input.key === 'Enter';
  if ((arrow || uses) && settings.tool === 'shape') return say(idle, SHAPE_KEYBOARD_MESSAGE);
  if (arrow) return pressShiftArrow(idle, arrow);
  if (uses) return applyTool(idle, newId);
  if (input.key === 'Delete' || input.key === 'Backspace') return deleteSelection(idle);
  if (input.key === 'Escape') {
    return idle.selection ? say({ ...idle, selection: null }, 'Nada elegido.') : idle;
  }
  return pressLetter(idle, input.key.toLowerCase());
}

/** Shift+arrow with a tool that works on things: moves the selected token, light or prop one cell and takes the cursor along. */
function nudge(idle: Idle, arrow: Arrow): KeyOutcome {
  const { map, selection } = idle;
  if (!selection || selection.type === 'zone') {
    return say(idle, 'Elige una ficha, una luz o un objeto para moverlo con Mayús y las flechas.');
  }
  const from =
    selection.type === 'token'
      ? (map.tokens.find((t) => t.id === selection.id) as MapToken)
      : selection.type === 'light'
        ? (map.lights.find((l) => l.id === selection.id) as Light)
        : (propsOf(map).find((p) => p.id === selection.id) as PlacedProp);
  const to = { x: from.x + arrow.dx, y: from.y + arrow.dy };
  const next = moveSelection(map, selection, to);
  if (next === map) return say(idle, moveBlockedMessage(map, selection, to));
  return say(
    { ...idle, map: next, cursor: to },
    `«${selectionName(map, selection)}» en la ${place(to)}.`,
  );
}

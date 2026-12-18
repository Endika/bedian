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

/**
 * What a key does on the canvas: arrows move the cursor cell, Shift+arrow puts the active edge tool on
 * that side of the cursor cell (or moves the selected token, light or prop one cell), Space or Enter uses the
 * active tool on the cursor cell, Delete removes the selection and Escape drops it, the letters of
 * `TOOL_KEYS` choose a tool and B switches the terrain brush between 1 and 3 cells.
 */
export function pressKey(state: EditorState, input: KeyInput, newId: () => string): KeyOutcome {
  const { map, settings } = state;
  const cursor = {
    x: Math.min(state.cursor.x, map.width - 1),
    y: Math.min(state.cursor.y, map.height - 1),
  };
  const selection =
    state.selection && selectionExists(map, state.selection) ? state.selection : null;
  const idle: EditorState & { handled: false; message: null } = {
    ...state,
    cursor,
    selection,
    message: null,
    handled: false,
  };
  if (input.ctrl) return idle;

  const arrow = ARROWS[input.key];
  if (arrow && !input.shift) {
    const next = {
      x: Math.min(Math.max(cursor.x + arrow.dx, 0), map.width - 1),
      y: Math.min(Math.max(cursor.y + arrow.dy, 0), map.height - 1),
    };
    return {
      ...idle,
      cursor: next,
      handled: true,
      message: describeCell(map, next, EDITOR_DISTANCE_UNIT),
    };
  }

  const acts = arrow !== undefined || input.key === ' ' || input.key === 'Enter';
  if (acts && settings.tool === 'shape') {
    return { ...idle, handled: true, message: SHAPE_KEYBOARD_MESSAGE };
  }

  if (arrow) {
    if (settings.tool === 'terrain' || settings.tool === 'floor' || settings.tool === 'ambience') {
      const what = PAINTED_THING[settings.tool];
      return { ...idle, handled: true, message: `Con ${what}, pinta con Espacio o Intro.` };
    }
    if (isEntityTool(settings.tool)) return nudge(idle, arrow);
    const next = paintEdgeWith(map, settings, sideAddress(map.width, cursor, arrow.side));
    const side = SIDE_NAMES[arrow.side];
    const target = `${side} de la ${place(cursor)}`;
    const message =
      next === map
        ? `Ya estaba así: lado ${target}.`
        : settings.tool === 'eraser'
          ? `Lado ${target} despejado.`
          : `${TOOL_LABELS[settings.tool]} en el lado ${target}.`;
    return { ...idle, map: next, handled: true, message };
  }

  if (input.key === ' ' || input.key === 'Enter') {
    if (isEdgeTool(settings.tool)) {
      return {
        ...idle,
        handled: true,
        message: 'Con muros y puertas, usa Mayús y una flecha para elegir el lado.',
      };
    }
    if (isEntityTool(settings.tool)) {
      const outcome = applyToolAt(map, settings, cursor, selection, newId);
      return { ...idle, ...outcome, handled: true };
    }
    const next = paintCellWith(map, settings, cursor);
    if (settings.tool === 'ambience') {
      const erasing = settings.ambienceMode === 'erase';
      const kind = AMBIENCE_LABELS[settings.ambienceKind].toLowerCase();
      const message =
        next === map
          ? `Ya estaba así: ${place(cursor)}.`
          : erasing
            ? `Se quita ${kind} de la ${place(cursor)}.`
            : `${AMBIENCE_LABELS[settings.ambienceKind]} (${(INTENSITY_LABELS[settings.ambienceIntensity] as string).toLowerCase()}) en la ${place(cursor)}.`;
      return { ...idle, map: next, handled: true, message };
    }
    if (settings.tool === 'floor') {
      const label =
        settings.material === null
          ? 'sin material'
          : MATERIAL_LABELS[settings.material].toLowerCase();
      const done = settings.floorMode === 'fill' ? `Zona rellenada (${label})` : `Suelo (${label})`;
      return {
        ...idle,
        map: next,
        handled: true,
        message:
          next === map ? `Ya estaba así: ${place(cursor)}.` : `${done} en la ${place(cursor)}.`,
      };
    }
    const label = TERRAIN_LABELS[settings.terrain].toLowerCase();
    return {
      ...idle,
      map: next,
      handled: true,
      message:
        next === map
          ? `Ya estaba así: ${place(cursor)}.`
          : `Terreno ${label} en la ${place(cursor)}.`,
    };
  }

  if (input.key === 'Delete' || input.key === 'Backspace') {
    if (!selection) return { ...idle, handled: true, message: 'No hay nada elegido que borrar.' };
    const name = selectionName(map, selection);
    return {
      ...idle,
      map: removeSelection(map, selection),
      selection: null,
      handled: true,
      message: `Se ha borrado «${name}»; Ctrl+Z lo devuelve.`,
    };
  }

  if (input.key === 'Escape') {
    return selection ? { ...idle, selection: null, handled: true, message: 'Nada elegido.' } : idle;
  }

  const letter = input.key.toLowerCase();
  if (letter === TURN_KEY) {
    const turned = turnProp(map, settings, selection);
    if (turned) return { ...idle, ...turned, handled: true };
  }
  const tool = TOOL_KEYS[letter];
  if (tool) {
    return {
      ...idle,
      settings: { ...settings, tool },
      handled: true,
      message: `Herramienta: ${TOOL_LABELS[tool]}.`,
    };
  }
  if (letter === BRUSH_KEY) {
    const brush = settings.brush === 1 ? 3 : 1;
    return {
      ...idle,
      settings: { ...settings, brush },
      handled: true,
      message: `Pincel de ${brush} por ${brush}.`,
    };
  }
  return idle;
}

/** Shift+arrow with a tool that works on things: moves the selected token, light or prop one cell and takes the cursor along. */
function nudge(
  idle: EditorState & { handled: false; message: null },
  arrow: { dx: number; dy: number },
): KeyOutcome {
  const { map, selection } = idle;
  if (!selection || selection.type === 'zone') {
    return {
      ...idle,
      handled: true,
      message: 'Elige una ficha, una luz o un objeto para moverlo con Mayús y las flechas.',
    };
  }
  const from =
    selection.type === 'token'
      ? (map.tokens.find((t) => t.id === selection.id) as MapToken)
      : selection.type === 'light'
        ? (map.lights.find((l) => l.id === selection.id) as Light)
        : (propsOf(map).find((p) => p.id === selection.id) as PlacedProp);
  const to = { x: from.x + arrow.dx, y: from.y + arrow.dy };
  const next = moveSelection(map, selection, to);
  if (next === map) {
    return { ...idle, handled: true, message: moveBlockedMessage(map, selection, to) };
  }
  return {
    ...idle,
    map: next,
    cursor: to,
    handled: true,
    message: `«${selectionName(map, selection)}» en la ${place(to)}.`,
  };
}

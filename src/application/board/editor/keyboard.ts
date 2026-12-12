import {
  type Cell,
  type EdgeAddress,
  horizontalIndex,
  verticalIndex,
} from '../../../domain/board/edges';
import type { GridMap } from '../../../domain/board/GridMap';
import { describeCell } from './describeMap';
import {
  isEdgeTool,
  paintEdgeWith,
  paintTerrainWith,
  TERRAIN_LABELS,
  TOOL_LABELS,
  type ToolId,
  type ToolSettings,
} from './tools';

export type KeyInput = { key: string; shift: boolean; ctrl: boolean };

export type EditorState = { map: GridMap; cursor: Cell; settings: ToolSettings };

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
  m: 'wall',
  p: 'door',
  v: 'window',
  s: 'secretDoor',
  g: 'eraser',
  t: 'terrain',
};

export const BRUSH_KEY = 'b';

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
 * that side of the cursor cell, Space or Enter paints the cursor cell with the terrain tool, the letters of
 * `TOOL_KEYS` choose a tool and B switches the terrain brush between 1 and 3 cells.
 */
export function pressKey(state: EditorState, input: KeyInput): KeyOutcome {
  const { map, settings } = state;
  const cursor = {
    x: Math.min(state.cursor.x, map.width - 1),
    y: Math.min(state.cursor.y, map.height - 1),
  };
  const idle: EditorState & { handled: false; message: null } = {
    ...state,
    cursor,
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
    return { ...idle, cursor: next, handled: true, message: describeCell(map, next) };
  }

  if (arrow) {
    if (!isEdgeTool(settings.tool)) {
      return { ...idle, handled: true, message: 'Con el terreno, pinta con Espacio o Intro.' };
    }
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
    const next = paintTerrainWith(map, settings, cursor);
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

  const letter = input.key.toLowerCase();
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

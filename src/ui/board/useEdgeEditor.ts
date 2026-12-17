import { useRef, useState } from 'preact/hooks';
import type { BoardSummary, ViewAnswer } from '../../application/board/BoardGateway';
import { sideAddress } from '../../application/board/editor/keyboard';
import type { Point } from '../../application/board/editor/snapToEdge';
import { DEFAULT_SETTINGS, edgeOfTool, type ToolId } from '../../application/board/editor/tools';
import type { Size, View } from '../../application/board/editor/viewport';
import type { StoredMap } from '../../application/board/MapRepository';
import type { BoardScene } from '../../application/board/table/boardScene';
import { cellAtCenter } from '../../application/board/table/cellAt';
import {
  type EdgeStep,
  edgeKey,
  stepsOf,
  stillAsLeft,
} from '../../application/board/table/edgeEditing';
import {
  type EdgeStroke,
  extendStroke,
  startStroke,
} from '../../application/board/table/edgeStroke';
import {
  findOriginal,
  pendingForOriginal,
  saveToOriginal,
} from '../../application/board/table/originalMap';
import { sendEdges } from '../../application/board/table/tableActions';
import {
  EDGES_CLEARED_MESSAGE,
  EDGES_NOT_WHOLE_MESSAGE,
  EDGES_NOTHING_MARKED_MESSAGE,
  EDGES_NOTHING_MESSAGE,
  EDGES_OFF_MESSAGE,
  EDGES_ON_MESSAGE,
  edgesMarkedMessage,
  ORIGINAL_CONFLICT_MESSAGE,
  ORIGINAL_FAILED_MESSAGE,
  ORIGINAL_SAVED_MESSAGE,
  UNDO_STALE_MESSAGE,
} from '../../application/board/table/tableMessages';
import { arrowStep } from '../../application/board/table/tokenControl';
import type { EdgeChange } from '../../domain/board/edgeChanges';
import type { Cell, EdgeAddress } from '../../domain/board/edges';
import type { DoorState } from '../../domain/board/GridMap';
import { useServices } from '../services/ServicesProvider';
import type { TableControl } from './useTableControl';

type Inputs = {
  board: BoardSummary;
  view: ViewAnswer;
  scene: BoardScene;
  isGm: boolean;
  /** Whether the person is looking at the whole board, as only the game master may: the edges they see are the real ones. */
  whole: boolean;
  seen: View;
  screen: Size;
  control: TableControl;
  /** Gives the keyboard back to the map. */
  focusMap(): void;
};

const SIDES = { up: 'north', down: 'south', left: 'west', right: 'east' } as const;

/**
 * The game master's way of editing walls, windows and doors in play: the edge tools of the map editor over
 * the board of the table. A stroke is gathered while the pointer drags, or with the keyboard (arrows
 * move the cursor, Shift and an arrow marks a side of its cell, Enter applies), and sent in one batch when
 * it ends. The last batch can be undone, and when the board was made from a map of the library, what was
 * changed can be carried to that map, only when the game master asks.
 */
export function useEdgeEditor({
  board,
  view,
  scene,
  isGm,
  whole,
  seen,
  screen,
  control,
  focusMap,
}: Inputs) {
  const { board: gateway, maps } = useServices();
  const [on, setOn] = useState(false);
  const [tool, setTool] = useState<ToolId>(DEFAULT_SETTINGS.tool);
  const [doorState, setDoorState] = useState<DoorState>(DEFAULT_SETTINGS.doorState);
  const [run, setRun] = useState<readonly EdgeAddress[]>([]);
  const [at, setAt] = useState<Cell | null>(null);
  const [last, setLast] = useState<readonly EdgeStep[] | null>(null);
  const [touched, setTouched] = useState<readonly EdgeAddress[]>([]);
  const [original, setOriginal] = useState<StoredMap | null>(null);
  const held = useRef<EdgeStroke | null>(null);
  const saving = useRef(false);
  const active = isGm && on;
  const { width, height } = scene.map;
  const layout = (): { width: number; height: number; cellPx: number } => ({
    width,
    height,
    cellPx: seen.cellPx,
  });

  const loadOriginal = async () =>
    setOriginal(await findOriginal(maps, board.sourceMapId, view.map));

  function toggle() {
    if (!on && !whole) return control.say(EDGES_NOT_WHOLE_MESSAGE);
    held.current = null;
    setRun([]);
    setAt(null);
    setOn(!on);
    control.say(on ? EDGES_OFF_MESSAGE : EDGES_ON_MESSAGE);
    if (!on) {
      loadOriginal();
      focusMap();
    }
  }

  function choose(next: ToolId) {
    setTool(next);
  }

  const after = () => edgeOfTool({ ...DEFAULT_SETTINGS, tool, doorState });

  async function apply(edges: readonly EdgeAddress[]) {
    const steps = stepsOf(view.map, edges, after());
    if (steps.length === 0) {
      setRun([]);
      return control.say(edges.length === 0 ? EDGES_NOTHING_MARKED_MESSAGE : EDGES_NOTHING_MESSAGE);
    }
    if (control.busy()) return;
    const outcome = await control.act(null, () =>
      sendEdges(gateway, board.id, view.version, steps, 'make'),
    );
    setRun([]);
    if (outcome.version === undefined) return;
    setLast(steps);
    setTouched((now) => uniqueOf([...now, ...steps.map(({ edge }) => edge)]));
  }

  /** Sends the last batch back, once, if what it changed is still as it left it. */
  async function undo() {
    if (!last || control.busy()) return;
    const steps = last;
    if (!stillAsLeft(view.map, steps)) {
      setLast(null);
      return control.say(UNDO_STALE_MESSAGE);
    }
    const outcome = await control.act(null, () =>
      sendEdges(gateway, board.id, view.version, steps, 'undo'),
    );
    if (outcome.version !== undefined) setLast(null);
  }

  const pending = original ? pendingForOriginal(view.map, original.map, touched) : [];

  /** Applies to the map of the library what the table changed, once, as the game master asked. */
  async function saveOriginal(stored: StoredMap, changes: readonly EdgeChange[]) {
    if (saving.current) return;
    saving.current = true;
    const saved = await saveToOriginal(maps, stored, changes);
    saving.current = false;
    if (saved.ok) {
      setOriginal(saved.stored);
      return control.say(ORIGINAL_SAVED_MESSAGE);
    }
    if (saved.error === 'conflict') await loadOriginal();
    control.say(saved.error === 'conflict' ? ORIGINAL_CONFLICT_MESSAGE : ORIGINAL_FAILED_MESSAGE);
  }

  const pointer = {
    grab(point: Point) {
      if (control.busy()) return false;
      held.current = startStroke(point, layout());
      setRun(held.current.run);
      return true;
    },
    drag(point: Point) {
      held.current = extendStroke(held.current as EdgeStroke, point, layout());
      setRun(held.current.run);
    },
    drop(point: Point) {
      pointer.drag(point);
      const { run: taken } = held.current as EdgeStroke;
      held.current = null;
      return apply(taken);
    },
    cancel() {
      held.current = null;
      setRun([]);
    },
    /** Whether a stroke is under way, so that the drag and the drop are its own. */
    busy: () => held.current !== null,
  };

  const startCursor = () => cellAtCenter(seen, screen, scene.map);

  /** The keys of the editor: arrows move the cursor, Shift and an arrow marks a side of its cell, Enter applies and Escape clears the marks, then leaves. */
  function onKeyDown(event: KeyboardEvent): boolean {
    if (!active) return false;
    const step = arrowStep(event.key);
    if (step) {
      event.preventDefault();
      const from = at ?? startCursor();
      if (event.shiftKey) {
        const marked = [...run, sideAddress(width, from, SIDES[step.side])];
        setAt(from);
        setRun(marked);
        control.say(edgesMarkedMessage(marked.length));
        return true;
      }
      const next = { x: from.x + step.dx, y: from.y + step.dy };
      if (next.x >= 0 && next.x < width && next.y >= 0 && next.y < height) setAt(next);
      return true;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      apply(run);
      return true;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      if (run.length > 0) {
        setRun([]);
        control.say(EDGES_CLEARED_MESSAGE);
      } else toggle();
      return true;
    }
    return false;
  }

  return {
    on: active,
    tool,
    doorState,
    run,
    cursor: active ? at : null,
    canUndo: last !== null,
    /** Carries the changes to the map of the library the board came from, or null when it has none to carry: the board came from no map of it, that map is gone or changed in size, or it has what was changed. */
    saveOriginal: original && pending.length > 0 ? () => saveOriginal(original, pending) : null,
    toggle,
    choose,
    setDoorState,
    apply: () => apply(run),
    undo,
    pointer,
    onKeyDown,
  };
}

function uniqueOf(edges: readonly EdgeAddress[]): EdgeAddress[] {
  return [...new Map(edges.map((edge) => [edgeKey(edge), edge])).values()];
}

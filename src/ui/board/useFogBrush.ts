import { useRef, useState } from 'preact/hooks';
import type { BoardSummary, FogMode, ViewAnswer } from '../../application/board/BoardGateway';
import type { Point } from '../../application/board/editor/snapToEdge';
import type { Size, View } from '../../application/board/editor/viewport';
import type { BoardScene } from '../../application/board/table/boardScene';
import { cellAtCenter, cellOfPoint, cellUnder } from '../../application/board/table/cellAt';
import { sendFog } from '../../application/board/table/tableActions';
import {
  FOG_CLEARED_MESSAGE,
  FOG_NONE_MESSAGE,
  FOG_NOTHING_MARKED_MESSAGE,
  FOG_OFF_MESSAGE,
  FOG_ON_MESSAGE,
  fogCursorMessage,
  fogMarkedMessage,
  fogModeMessage,
} from '../../application/board/table/tableMessages';
import { arrowStep } from '../../application/board/table/tokenControl';
import type { Cell } from '../../domain/board/edges';
import {
  addCells,
  BRUSH_SIZES,
  type BrushSize,
  brushFootprint,
  cellsBetween,
} from '../../domain/board/fog/brush';
import { useServices } from '../services/ServicesProvider';
import type { TableControl } from './useTableControl';

type Inputs = {
  board: BoardSummary;
  view: ViewAnswer;
  scene: BoardScene;
  isGm: boolean;
  seen: View;
  screen: Size;
  control: TableControl;
  /** Gives the keyboard back to the map. */
  focusMap(): void;
};

type Stroke = { cells: Cell[]; last: Cell };
type Origin = { left: number; top: number };

/**
 * The game master's fog brush: a square that paints cells of what the party remembers, either hiding
 * them again (`cover`) or making them explored (`reveal`). The cells stay marked until the server has taken them, so a refused stroke is not painted again by hand. A stroke is gathered while the pointer
 * drags, or with the keyboard (arrows move the cursor, Space marks, Enter applies), and sent in one go
 * when it ends, so the board is only asked once.
 */
export function useFogBrush({ board, view, scene, isGm, seen, screen, control, focusMap }: Inputs) {
  const { board: gateway } = useServices();
  const [on, setOn] = useState(false);
  const [mode, setModeState] = useState<FogMode>('cover');
  const [size, setSize] = useState<BrushSize>(BRUSH_SIZES[1]);
  const [marked, setMarked] = useState<Cell[]>([]);
  const [at, setAt] = useState<Cell | null>(null);
  const held = useRef<Stroke | null>(null);
  const { width, height } = scene.map;
  const hasFog = scene.fog !== null;
  const active = isGm && on;

  const footprint = (center: Cell) => brushFootprint(center, size, width, height);
  const inside = (cell: Cell) => cell.x >= 0 && cell.x < width && cell.y >= 0 && cell.y < height;

  function toggle() {
    if (!on && !hasFog) return control.say(FOG_NONE_MESSAGE);
    held.current = null;
    setMarked([]);
    setAt(null);
    setOn(!on);
    control.say(on ? FOG_OFF_MESSAGE : FOG_ON_MESSAGE);
    if (!on) focusMap();
  }

  function setMode(next: FogMode) {
    setModeState(next);
    control.say(fogModeMessage(next));
  }

  async function apply(cells: readonly Cell[]) {
    if (cells.length === 0) return control.say(FOG_NOTHING_MARKED_MESSAGE);
    if (control.busy()) return;
    const outcome = await control.act(null, () =>
      sendFog(gateway, board.id, view.version, cells, mode),
    );
    if (outcome.version !== undefined) setMarked([]);
  }

  const cellOf = (point: Point): Cell => cellOfPoint(point, seen.cellPx);

  const pointer = {
    grab(point: Point) {
      if (control.busy()) return false;
      const center = cellOf(point);
      held.current = { cells: addCells(marked, footprint(center)), last: center };
      setMarked(held.current.cells);
      setAt(center);
      return true;
    },
    drag(point: Point) {
      const stroke = held.current as Stroke;
      const center = cellOf(point);
      if (center.x === stroke.last.x && center.y === stroke.last.y) return;
      const painted = cellsBetween(stroke.last, center).flatMap(footprint);
      held.current = { cells: addCells(stroke.cells, painted), last: center };
      setMarked(held.current.cells);
      setAt(center);
    },
    drop(point: Point) {
      pointer.drag(point);
      const { cells } = held.current as Stroke;
      held.current = null;
      return apply(cells);
    },
    cancel() {
      held.current = null;
      setMarked([]);
    },
    /** Whether a stroke is under way, so that the drag and the drop are its own. */
    busy: () => held.current !== null,
  };

  /** Shows where the brush would paint, under the pointer. */
  function hover(event: PointerEvent, origin: Origin) {
    if (!active || event.pointerType === 'touch') return;
    const cell = cellUnder(
      seen,
      { x: origin.left, y: origin.top },
      { x: event.clientX, y: event.clientY },
    );
    setAt((now) => (now && now.x === cell.x && now.y === cell.y ? now : cell));
  }

  function leave() {
    if (held.current === null) setAt(null);
  }

  const startCursor = () => cellAtCenter(seen, screen, scene.map);

  function mark(center: Cell) {
    const next = addCells(marked, footprint(center));
    setMarked(next);
    control.say(fogMarkedMessage(next.length));
  }

  /** The keys of the brush: arrows move it, Space marks, Enter applies and Escape clears the marks, then leaves. */
  function onKeyDown(event: KeyboardEvent): boolean {
    if (!active) return false;
    const step = arrowStep(event.key);
    if (step) {
      event.preventDefault();
      const from = at ?? startCursor();
      const next = { x: from.x + step.dx, y: from.y + step.dy };
      if (inside(next)) {
        setAt(next);
        control.say(fogCursorMessage(next));
      }
      return true;
    }
    if (event.key === ' ') {
      event.preventDefault();
      const center = at ?? startCursor();
      setAt(center);
      mark(center);
      return true;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      apply(marked.length > 0 ? marked : footprint(at ?? startCursor()));
      return true;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      if (marked.length > 0) {
        setMarked([]);
        control.say(FOG_CLEARED_MESSAGE);
      } else toggle();
      return true;
    }
    return false;
  }

  return {
    on: active,
    mode,
    size,
    hasFog,
    marked,
    /** The cells the brush would paint where it is. */
    under: active && at ? footprint(at) : [],
    toggle,
    setMode,
    setSize,
    apply: () => apply(marked),
    pointer,
    hover,
    leave,
    onKeyDown,
  };
}

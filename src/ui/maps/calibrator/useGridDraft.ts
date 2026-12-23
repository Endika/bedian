import { useState } from 'preact/hooks';
import {
  CALIBRATION_MESSAGES,
  type Grid,
  gridFromRect,
  type ImagePoint,
  nudgeOffset,
  type Rect,
  resizeCell,
  withOffset,
} from '../../../application/board/editor/calibration';
import { MAX_CELL_PX, MIN_CELL_PX } from '../../../domain/board/GridMap';

export const SIZE_RANGE_MESSAGE = `El tamaño de la casilla va de ${MIN_CELL_PX} a ${MAX_CELL_PX} píxeles de la imagen.`;
const OFFSET_WHOLE_MESSAGE = 'El desplazamiento ha de ser un número entero de píxeles.';

/** The grid as it is being placed, the box drawn to compute it and what is wrong with the last thing asked. */
export function useGridDraft(initial: Grid, middle: () => ImagePoint) {
  const [grid, setGrid] = useState(initial);
  const [box, setBox] = useState<Rect | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [, repaint] = useState(0);

  const edit = (next: Grid) => {
    setGrid(next);
    setBox(null);
    setProblem(null);
  };
  /** Says what was wrong with a field and brings back the value the grid has, even if the message is the one already shown. */
  const reject = (message: string) => {
    setProblem(message);
    repaint((count) => count + 1);
  };
  const setSize = (cellPx: number) => {
    if (!Number.isInteger(cellPx) || cellPx < MIN_CELL_PX || cellPx > MAX_CELL_PX) {
      reject(SIZE_RANGE_MESSAGE);
    } else edit(resizeCell(grid, cellPx, middle()));
  };

  return {
    grid,
    box,
    problem,
    setSize,
    setOffset(offsetX: number, offsetY: number) {
      if (Number.isInteger(offsetX) && Number.isInteger(offsetY)) {
        edit(withOffset(grid, offsetX, offsetY));
      } else reject(OFFSET_WHOLE_MESSAGE);
    },
    nudge: (dx: number, dy: number) => edit(nudgeOffset(grid, dx, dy)),
    resizeBy(delta: number) {
      const next = grid.cellPx + delta;
      if (next >= MIN_CELL_PX && next <= MAX_CELL_PX) setSize(next);
    },
    reset: () => edit(initial),
    startBox: () => setProblem(null),
    drawBox: setBox,
    /** Computes the grid from the box drawn, which stays on the picture either way. */
    finishBox(rect: Rect) {
      const result = gridFromRect(rect);
      if (result.ok) setGrid(result.grid);
      setProblem(result.ok ? null : CALIBRATION_MESSAGES[result.problem]);
      setBox(rect);
    },
  };
}

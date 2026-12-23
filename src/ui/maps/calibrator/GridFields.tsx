import { useState } from 'preact/hooks';
import { MAX_CELL_PX, MIN_CELL_PX } from '../../../domain/board/GridMap';
import type { useGridDraft } from './useGridDraft';

/** The long step of the buttons and of the arrows with Shift, in pixels. */
export const BIG_STEP = 10;

const PAD = [
  { arrow: '←', where: 'a la izquierda', dx: -1, dy: 0 },
  { arrow: '↑', where: 'hacia arriba', dx: 0, dy: -1 },
  { arrow: '↓', where: 'hacia abajo', dx: 0, dy: 1 },
  { arrow: '→', where: 'a la derecha', dx: 1, dy: 0 },
] as const;

/** The size of a cell and the offset of the grid, by hand or by steps. */
export function GridFields({ draft }: { draft: ReturnType<typeof useGridDraft> }) {
  const { grid } = draft;
  const [step, setStep] = useState(1);
  return (
    <>
      <fieldset class="calibrator-group">
        <legend>Tamaño de casilla</legend>
        <div class="calibrator-row">
          <button
            type="button"
            class="tool"
            aria-label="Casilla más pequeña"
            onClick={() => draft.resizeBy(-step)}
          >
            −
          </button>
          <label>
            <span class="visually-hidden">Píxeles de la imagen por casilla</span>
            <input
              type="number"
              inputMode="numeric"
              min={MIN_CELL_PX}
              max={MAX_CELL_PX}
              value={grid.cellPx}
              onChange={(event) => draft.setSize(Number(event.currentTarget.value))}
            />
          </label>
          <button
            type="button"
            class="tool"
            aria-label="Casilla más grande"
            onClick={() => draft.resizeBy(step)}
          >
            +
          </button>
        </div>
      </fieldset>
      <fieldset class="calibrator-group">
        <legend>Desplazamiento</legend>
        <div class="calibrator-row">
          <label>
            Horizontal
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={grid.cellPx - 1}
              value={grid.offsetX}
              onChange={(event) => draft.setOffset(Number(event.currentTarget.value), grid.offsetY)}
            />
          </label>
          <label>
            Vertical
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={grid.cellPx - 1}
              value={grid.offsetY}
              onChange={(event) => draft.setOffset(grid.offsetX, Number(event.currentTarget.value))}
            />
          </label>
        </div>
        <fieldset class="calibrator-pad">
          <legend class="visually-hidden">Mover la rejilla</legend>
          {PAD.map(({ arrow, where, dx, dy }) => (
            <button
              key={arrow}
              type="button"
              class="tool"
              aria-label={`Mover la rejilla ${where}`}
              onClick={() => draft.nudge(dx * step, dy * step)}
            >
              {arrow}
            </button>
          ))}
        </fieldset>
        <fieldset class="bar-group">
          <legend class="visually-hidden">Paso de los botones</legend>
          {[1, BIG_STEP].map((pixels) => (
            <button
              key={pixels}
              type="button"
              class="tool"
              aria-pressed={step === pixels}
              onClick={() => setStep(pixels)}
            >
              {pixels} px
            </button>
          ))}
        </fieldset>
      </fieldset>
    </>
  );
}

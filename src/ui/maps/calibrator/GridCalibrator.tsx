import { useEffect, useRef, useState } from 'preact/hooks';
import {
  describeGrid,
  describeMissing,
  type Grid,
  type ImageSize,
  missingCells,
} from '../../../application/board/editor/calibration';
import { ZOOM_STEP } from '../../../application/board/editor/viewport';
import type { BackgroundLayer } from '../drawContext';
import { EditorIcon } from '../icons';
import { CalibratorCanvas } from './CalibratorCanvas';
import { GridFields } from './GridFields';
import { useGridDraft } from './useGridDraft';
import { useImageView } from './useImageView';

type Props = {
  image: BackgroundLayer;
  /** The size of the map in cells. */
  map: ImageSize;
  grid: Grid;
  onApply(grid: Grid): void;
  onCancel(): void;
};

const FOCUSABLE = 'button:not([aria-disabled="true"]), input, canvas[tabindex="0"], [href]';

/**
 * Places the grid on the picture, in a dialog over the editor: drag a box over 3×3 cells of the drawing
 * and the grid is computed from it; then the size and the offset are adjusted by whole pixels with the
 * fields, the buttons or the arrow keys, while the picture can be moved and zoomed to see each line. What
 * is done here is only a draft until Aplicar, which hands the grid to the editor as one step of its history.
 */
export function GridCalibrator({ image, map, grid: initial, onApply, onCancel }: Props) {
  const root = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [moves, setMoves] = useState(false);
  const seen = useImageView(image, frame, canvas);
  const draft = useGridDraft(initial, seen.middle);
  const { grid, problem } = draft;

  useEffect(() => heading.current?.focus(), []);

  const onKeyDown = (event: KeyboardEvent) => {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      onCancel();
      return;
    }
    if (event.key !== 'Tab') return;
    const items = [...(root.current as HTMLElement).querySelectorAll<HTMLElement>(FOCUSABLE)];
    const first = items[0] as HTMLElement;
    const last = items[items.length - 1] as HTMLElement;
    if (event.shiftKey && (event.target === first || event.target === heading.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && event.target === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const missing = describeMissing(missingCells(map, grid, image));
  const reset = () => {
    draft.reset();
    seen.fit();
  };

  return (
    <section
      class="calibrator"
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-labelledby="calibrator-title"
      onKeyDown={onKeyDown}
    >
      <div class="calibrator-head">
        <h2 id="calibrator-title" ref={heading} tabIndex={-1}>
          Calibrar la rejilla
        </h2>
        <button type="button" class="icon-button" aria-label="Cancelar" onClick={onCancel}>
          <EditorIcon name="close" size={20} />
        </button>
      </div>
      <div class="calibrator-stage">
        <div class="calibrator-view">
          <fieldset class="bar-group">
            <legend class="visually-hidden">Qué hace el arrastre</legend>
            {[false, true].map((moving) => (
              <button
                key={String(moving)}
                type="button"
                class="tool"
                aria-pressed={moves === moving}
                onClick={() => setMoves(moving)}
              >
                {moving ? 'Mover vista' : 'Recuadro'}
              </button>
            ))}
          </fieldset>
          <fieldset class="bar-group">
            <legend class="visually-hidden">Zoom de la imagen</legend>
            <button
              type="button"
              class="icon-button"
              aria-label="Alejar la imagen"
              onClick={() => seen.zoom(1 / ZOOM_STEP)}
            >
              <EditorIcon name="zoomOut" />
            </button>
            <button
              type="button"
              class="icon-button"
              aria-label="Acercar la imagen"
              onClick={() => seen.zoom(ZOOM_STEP)}
            >
              <EditorIcon name="zoomIn" />
            </button>
            <button
              type="button"
              class="icon-button"
              aria-label="Ver toda la imagen"
              onClick={seen.fit}
            >
              <EditorIcon name="fit" />
            </button>
          </fieldset>
        </div>
        <div class="calibrator-frame" ref={frame}>
          <CalibratorCanvas
            canvas={canvas}
            image={image}
            map={map}
            seen={seen}
            draft={draft}
            moves={moves}
          />
        </div>
      </div>
      <div class="calibrator-side">
        <div class="calibrator-fields">
          <p id="calibrator-help" class="panel-lead">
            Arrastra un recuadro sobre 3×3 casillas del dibujo, de esquina a esquina. Después afina
            el tamaño y el desplazamiento hasta que las líneas doradas coincidan con las del dibujo.
            Con el foco en la imagen, las flechas mueven la rejilla (Mayús, de diez en diez) y + y −
            cambian la casilla.
          </p>
          {problem ? (
            <p class="form-error" role="alert">
              {problem}
            </p>
          ) : null}
          <GridFields draft={draft} />
          <p class="calibrator-summary" role="status" aria-live="polite">
            {describeGrid(grid)}
          </p>
          {missing ? <p class="form-note">{missing}</p> : null}
        </div>
        <div class="calibrator-actions">
          <button type="button" class="tool tool-primary" onClick={() => onApply(grid)}>
            Aplicar rejilla
          </button>
          <button type="button" class="tool" onClick={reset}>
            Restablecer
          </button>
          <button type="button" class="tool" onClick={onCancel}>
            Cancelar
          </button>
        </div>
      </div>
    </section>
  );
}

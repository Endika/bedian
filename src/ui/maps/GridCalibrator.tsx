import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  CALIBRATION_MESSAGES,
  describeGrid,
  describeMissing,
  type Grid,
  gridFromRect,
  type ImagePoint,
  type ImageSize,
  missingCells,
  nudgeOffset,
  type Rect,
  rectBetween,
  resizeCell,
  withOffset,
} from '../../application/board/editor/calibration';
import {
  fitImage,
  type ImageView,
  panImage,
  pinchImage,
  type ScaleLimits,
  scaleLimits,
  toImagePoint,
  zoomImage,
} from '../../application/board/editor/imageView';
import { type Size, wheelFactor, ZOOM_STEP } from '../../application/board/editor/viewport';
import { MAX_CELL_PX, MIN_CELL_PX } from '../../domain/board/GridMap';
import { drawCalibrator } from './drawCalibrator';
import { type BackgroundLayer, backingRatio, type DrawContext, type Palette } from './drawMap';
import { EditorIcon } from './icons';
import { readPalette } from './palette';
import { useThemeVersion } from './useThemeVersion';

/** The box the picture is fitted to until the frame has been measured. */
const FIRST_BOX: Size = { width: 800, height: 520 };
/** A drag shorter than this, in screen pixels, is a touch and draws no box. */
const MIN_DRAG = 6;
const BIG_STEP = 10;

export const SIZE_RANGE_MESSAGE = `El tamaño de la casilla va de ${MIN_CELL_PX} a ${MAX_CELL_PX} píxeles de la imagen.`;
export const OFFSET_WHOLE_MESSAGE = 'El desplazamiento ha de ser un número entero de píxeles.';

type Mode = 'box' | 'move';

type Gesture =
  | { kind: 'box'; from: ImagePoint; rect: Rect | null }
  | { kind: 'pan'; last: ImagePoint }
  | { kind: 'pinch'; view: ImageView; from: readonly [ImagePoint, ImagePoint] };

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
  const pointers = useRef(new Map<number, ImagePoint>());
  const gesture = useRef<Gesture | null>(null);
  const paints = useRef<{ theme: number; palette: Palette } | null>(null);
  /** Set once the person zooms or pans: from then on a resize keeps their view instead of fitting the picture again. */
  const touched = useRef(false);
  const [grid, setGrid] = useState(initial);
  const [box, setBox] = useState<Rect | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('box');
  const [step, setStep] = useState(1);
  const [, repaint] = useState(0);
  const [measured, setMeasured] = useState<Size | null>(null);
  const [resized, setResized] = useState(0);
  const [view, setView] = useState<ImageView>(() => fitImage(image, FIRST_BOX));
  const theme = useThemeVersion();
  const screen = measured ?? FIRST_BOX;
  const pixelRatio = backingRatio(window.devicePixelRatio, screen.width, screen.height);
  const limits: ScaleLimits = scaleLimits(image, screen);
  const latest = useRef({ view, limits });
  latest.current = { view, limits };

  useEffect(() => heading.current?.focus(), []);

  useLayoutEffect(() => {
    const { clientWidth, clientHeight } = frame.current as HTMLDivElement;
    if (clientWidth === 0 || clientHeight === 0) return;
    if (clientWidth === measured?.width && clientHeight === measured.height) return;
    const size = { width: clientWidth, height: clientHeight };
    setMeasured(size);
    if (!measured || !touched.current) {
      setView(fitImage(image, size));
    } else {
      const kept = toImagePoint(view, { x: measured.width / 2, y: measured.height / 2 });
      setView({
        scale: view.scale,
        x: size.width / 2 - kept.x * view.scale,
        y: size.height / 2 - kept.y * view.scale,
      });
    }
  });

  useEffect(() => {
    const remeasure = () => setResized((count) => count + 1);
    window.addEventListener('resize', remeasure);
    return () => window.removeEventListener('resize', remeasure);
  }, []);

  useEffect(() => {
    const element = canvas.current as HTMLCanvasElement;
    const ctx = element.getContext('2d') as DrawContext | null;
    if (!ctx) return;
    if (paints.current?.theme !== theme) {
      paints.current = { theme, palette: readPalette(element.parentElement as HTMLElement) };
    }
    drawCalibrator(
      ctx,
      { image, view, screen, pixelRatio, grid, map, box },
      paints.current.palette,
    );
  }, [image, view, screen.width, screen.height, pixelRatio, grid, map, box, theme, resized]);

  const local = (event: MouseEvent): ImagePoint => {
    const rect = (canvas.current as HTMLCanvasElement).getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  useEffect(() => {
    const element = canvas.current as HTMLCanvasElement;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const now = latest.current;
      touched.current = true;
      setView(
        zoomImage(now.view, wheelFactor(event.deltaY, event.deltaMode), local(event), now.limits),
      );
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, []);

  const centre = (): ImagePoint => ({ x: screen.width / 2, y: screen.height / 2 });
  const zoom = (factor: number) => {
    touched.current = true;
    setView(zoomImage(view, factor, centre(), limits));
  };
  const fitToFrame = () => {
    touched.current = false;
    setView(fitImage(image, screen));
  };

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
      return;
    }
    edit(resizeCell(grid, cellPx, toImagePoint(view, centre())));
  };
  const setOffset = (offsetX: number, offsetY: number) => {
    if (!Number.isInteger(offsetX) || !Number.isInteger(offsetY)) {
      reject(OFFSET_WHOLE_MESSAGE);
      return;
    }
    edit(withOffset(grid, offsetX, offsetY));
  };
  const nudge = (dx: number, dy: number) => edit(nudgeOffset(grid, dx, dy));
  const resizeBy = (delta: number) => {
    const next = grid.cellPx + delta;
    if (next >= MIN_CELL_PX && next <= MAX_CELL_PX) setSize(next);
  };

  const finishBox = (rect: Rect | null) => {
    if (!rect || Math.max(rect.width, rect.height) * view.scale < MIN_DRAG) {
      setBox(null);
      return;
    }
    const result = gridFromRect(rect);
    if (result.ok) {
      setGrid(result.grid);
      setProblem(null);
    } else {
      setProblem(CALIBRATION_MESSAGES[result.problem]);
    }
    setBox(rect);
  };

  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0 && event.button !== 1) return;
    const point = local(event);
    pointers.current.set(event.pointerId, point);
    (event.currentTarget as HTMLCanvasElement).setPointerCapture(event.pointerId);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()] as [ImagePoint, ImagePoint];
      touched.current = true;
      gesture.current = { kind: 'pinch', view, from: [a, b] };
      setBox(null);
      return;
    }
    if (pointers.current.size > 2) return;
    if (event.button === 1 || mode === 'move') {
      event.preventDefault();
      touched.current = true;
      gesture.current = { kind: 'pan', last: point };
      return;
    }
    gesture.current = { kind: 'box', from: toImagePoint(view, point), rect: null };
    setProblem(null);
  };

  const onPointerMove = (event: PointerEvent) => {
    if (!pointers.current.has(event.pointerId)) return;
    const point = local(event);
    pointers.current.set(event.pointerId, point);
    const current = gesture.current;
    if (!current) return;
    if (current.kind === 'pinch') {
      const [a, b] = [...pointers.current.values()] as [ImagePoint, ImagePoint];
      setView(pinchImage(current.view, current.from, [a, b], latest.current.limits));
    } else if (current.kind === 'pan') {
      const { last } = current;
      current.last = point;
      setView((now) => panImage(now, point.x - last.x, point.y - last.y, image, screen));
    } else {
      current.rect = rectBetween(current.from, toImagePoint(latest.current.view, point), image);
      setBox(current.rect);
    }
  };

  const release = (event: PointerEvent, finished: boolean) => {
    if (!pointers.current.delete(event.pointerId)) return;
    const current = gesture.current;
    if (current?.kind === 'pinch') {
      if (pointers.current.size < 2) gesture.current = null;
      return;
    }
    gesture.current = null;
    if (current?.kind !== 'box') return;
    if (finished) finishBox(current.rect);
    else setBox(null);
  };

  const onCanvasKey = (event: KeyboardEvent) => {
    const amount = event.shiftKey ? BIG_STEP : 1;
    const arrows: Record<string, [number, number]> = {
      ArrowLeft: [-amount, 0],
      ArrowRight: [amount, 0],
      ArrowUp: [0, -amount],
      ArrowDown: [0, amount],
    };
    const move = arrows[event.key];
    if (move) {
      event.preventDefault();
      nudge(move[0], move[1]);
    } else if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      resizeBy(amount);
    } else if (event.key === '-' || event.key === '_') {
      event.preventDefault();
      resizeBy(-amount);
    } else if (event.key === '0') {
      event.preventDefault();
      fitToFrame();
    }
  };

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
    edit(initial);
    fitToFrame();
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
            <button
              type="button"
              class="tool"
              aria-pressed={mode === 'box'}
              onClick={() => setMode('box')}
            >
              Recuadro
            </button>
            <button
              type="button"
              class="tool"
              aria-pressed={mode === 'move'}
              onClick={() => setMode('move')}
            >
              Mover vista
            </button>
          </fieldset>
          <fieldset class="bar-group">
            <legend class="visually-hidden">Zoom de la imagen</legend>
            <button
              type="button"
              class="icon-button"
              aria-label="Alejar la imagen"
              onClick={() => zoom(1 / ZOOM_STEP)}
            >
              <EditorIcon name="zoomOut" />
            </button>
            <button
              type="button"
              class="icon-button"
              aria-label="Acercar la imagen"
              onClick={() => zoom(ZOOM_STEP)}
            >
              <EditorIcon name="zoomIn" />
            </button>
            <button
              type="button"
              class="icon-button"
              aria-label="Ver toda la imagen"
              onClick={fitToFrame}
            >
              <EditorIcon name="fit" />
            </button>
          </fieldset>
        </div>
        <div class="calibrator-frame" ref={frame}>
          {/* biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: "application" makes screen readers pass the arrow keys to the calibrator */}
          <canvas
            ref={canvas}
            class="calibrator-canvas"
            width={Math.round(screen.width * pixelRatio)}
            height={Math.round(screen.height * pixelRatio)}
            style={{ width: `${screen.width}px`, height: `${screen.height}px` }}
            data-mode={mode}
            tabIndex={0}
            role="application"
            aria-label="Imagen de fondo con la rejilla encima"
            aria-describedby="calibrator-help"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={(event) => release(event, true)}
            onPointerCancel={(event) => release(event, false)}
            onLostPointerCapture={(event) => release(event, false)}
            onKeyDown={onCanvasKey}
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
          <fieldset class="calibrator-group">
            <legend>Tamaño de casilla</legend>
            <div class="calibrator-row">
              <button
                type="button"
                class="tool"
                aria-label="Casilla más pequeña"
                onClick={() => resizeBy(-step)}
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
                  onChange={(event) => setSize(Number(event.currentTarget.value))}
                />
              </label>
              <button
                type="button"
                class="tool"
                aria-label="Casilla más grande"
                onClick={() => resizeBy(step)}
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
                  onChange={(event) => setOffset(Number(event.currentTarget.value), grid.offsetY)}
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
                  onChange={(event) => setOffset(grid.offsetX, Number(event.currentTarget.value))}
                />
              </label>
            </div>
            <fieldset class="calibrator-pad">
              <legend class="visually-hidden">Mover la rejilla</legend>
              <button
                type="button"
                class="tool"
                aria-label="Mover la rejilla a la izquierda"
                onClick={() => nudge(-step, 0)}
              >
                ←
              </button>
              <button
                type="button"
                class="tool"
                aria-label="Mover la rejilla hacia arriba"
                onClick={() => nudge(0, -step)}
              >
                ↑
              </button>
              <button
                type="button"
                class="tool"
                aria-label="Mover la rejilla hacia abajo"
                onClick={() => nudge(0, step)}
              >
                ↓
              </button>
              <button
                type="button"
                class="tool"
                aria-label="Mover la rejilla a la derecha"
                onClick={() => nudge(step, 0)}
              >
                →
              </button>
            </fieldset>
            <fieldset class="bar-group">
              <legend class="visually-hidden">Paso de los botones</legend>
              <button
                type="button"
                class="tool"
                aria-pressed={step === 1}
                onClick={() => setStep(1)}
              >
                1 px
              </button>
              <button
                type="button"
                class="tool"
                aria-pressed={step === BIG_STEP}
                onClick={() => setStep(BIG_STEP)}
              >
                10 px
              </button>
            </fieldset>
          </fieldset>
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

import type { RefObject } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import {
  type ImagePoint,
  type ImageSize,
  type Rect,
  rectBetween,
} from '../../../application/board/editor/calibration';
import type { ImageView } from '../../../application/board/editor/imageView';
import { type BackgroundLayer, backingRatio, type DrawContext, type Palette } from '../drawContext';
import { readPalette } from '../palette';
import { useThemeVersion } from '../useThemeVersion';
import { drawCalibrator } from './drawCalibrator';
import { BIG_STEP } from './GridFields';
import type { useGridDraft } from './useGridDraft';
import type { useImageView } from './useImageView';

/** A drag shorter than this, in screen pixels, is a touch and draws no box. */
const MIN_DRAG = 6;

type Gesture =
  | { kind: 'box'; from: ImagePoint; rect: Rect | null }
  | { kind: 'pan'; last: ImagePoint }
  | { kind: 'pinch'; view: ImageView; from: readonly [ImagePoint, ImagePoint] };

type Props = {
  canvas: RefObject<HTMLCanvasElement | null>;
  image: BackgroundLayer;
  map: ImageSize;
  seen: ReturnType<typeof useImageView>;
  draft: ReturnType<typeof useGridDraft>;
  /** Whether a drag moves the picture; otherwise it draws the box. */
  moves: boolean;
};

/** The picture with the grid over it: a drag draws the box or moves the picture, two fingers zoom it and the arrows move the grid. */
export function CalibratorCanvas({ canvas, image, map, seen, draft, moves }: Props) {
  const pointers = useRef(new Map<number, ImagePoint>());
  const gesture = useRef<Gesture | null>(null);
  const paints = useRef<{ theme: number; palette: Palette } | null>(null);
  const theme = useThemeVersion();
  const { view, screen, resized } = seen;
  const { grid, box } = draft;
  const pixelRatio = backingRatio(window.devicePixelRatio, screen.width, screen.height);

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

  const pair = () => [...pointers.current.values()] as [ImagePoint, ImagePoint];

  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0 && event.button !== 1) return;
    const point = seen.pointOf(event);
    pointers.current.set(event.pointerId, point);
    (event.currentTarget as HTMLCanvasElement).setPointerCapture(event.pointerId);
    if (pointers.current.size > 2) return;
    if (pointers.current.size === 2) {
      gesture.current = { kind: 'pinch', view, from: pair() };
      draft.drawBox(null);
    } else if (event.button === 1 || moves) {
      event.preventDefault();
      gesture.current = { kind: 'pan', last: point };
    } else {
      gesture.current = { kind: 'box', from: seen.onImage(point), rect: null };
      draft.startBox();
    }
  };

  const onPointerMove = (event: PointerEvent) => {
    if (!pointers.current.has(event.pointerId)) return;
    const point = seen.pointOf(event);
    pointers.current.set(event.pointerId, point);
    const current = gesture.current;
    if (!current) return;
    if (current.kind === 'pinch') seen.pinch(current.view, current.from, pair());
    else if (current.kind === 'pan') {
      seen.pan(current.last, point);
      current.last = point;
    } else {
      current.rect = rectBetween(current.from, seen.onImage(point), image);
      draft.drawBox(current.rect);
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
    const { rect } = current;
    const drawn = rect && Math.max(rect.width, rect.height) * view.scale >= MIN_DRAG;
    if (finished && drawn) draft.finishBox(rect);
    else draft.drawBox(null);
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
      draft.nudge(move[0], move[1]);
    } else if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      draft.resizeBy(amount);
    } else if (event.key === '-' || event.key === '_') {
      event.preventDefault();
      draft.resizeBy(-amount);
    } else if (event.key === '0') {
      event.preventDefault();
      seen.fit();
    }
  };

  return (
    <>
      {/* biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: "application" makes screen readers pass the arrow keys to the calibrator */}
      <canvas
        ref={canvas}
        class="calibrator-canvas"
        width={Math.round(screen.width * pixelRatio)}
        height={Math.round(screen.height * pixelRatio)}
        style={{ width: `${screen.width}px`, height: `${screen.height}px` }}
        data-mode={moves ? 'move' : 'box'}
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
    </>
  );
}

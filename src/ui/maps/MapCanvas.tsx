import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Selection } from '../../application/board/editor/entities';
import type { Point } from '../../application/board/editor/snapToEdge';
import type { Cell } from '../../domain/board/edges';
import type { GridMap } from '../../domain/board/GridMap';
import { backingRatio, canvasSize, type DrawContext, drawMap, type Palette } from './drawMap';
import { readPalette } from './palette';

export const CANVAS_MARGIN = 10;

/** The window of the canvas until the frame has been measured. */
const FIRST_VIEWPORT = { width: 1280, height: 800 };

export type MapCanvasProps = {
  map: GridMap;
  cellPx: number;
  cursor: Cell | null;
  selection: Selection | null;
  /** A cell to bring into view when it changes, such as the one just picked. */
  reveal: Cell | null;
  label: string;
  describedBy: string;
  /** Points are in map pixels: the origin is the top left corner of the map. */
  onStrokeStart(point: Point): void;
  onStrokeMove(point: Point): void;
  onStrokeEnd(): void;
  onStrokeCancel(): void;
  onKeyDown(event: KeyboardEvent): void;
  onFocus(): void;
  onBlur(): void;
};

function useThemeVersion(): number {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const bump = () => setVersion((count) => count + 1);
    const observer = new MutationObserver(bump);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    const scheme = window.matchMedia('(prefers-color-scheme: dark)');
    scheme.addEventListener('change', bump);
    return () => {
      observer.disconnect();
      scheme.removeEventListener('change', bump);
    };
  }, []);
  return version;
}

/**
 * The drawing surface. The canvas is only as big as the frame that shows it and stays put while the frame
 * scrolls, drawing the part of the map in view, so a big map costs no more memory or time than a small one.
 * One finger or the mouse draws; a second finger cancels the stroke and the two of them pan. Redraws are
 * asked for freely and done once a frame.
 */
export function MapCanvas(props: MapCanvasProps) {
  const { map, cellPx, cursor, selection, reveal, label, describedBy } = props;
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const touches = useRef(new Map<number, Point>());
  const drawing = useRef<number | null>(null);
  const palette = useRef<{ theme: number; colours: Palette } | null>(null);
  const [measured, setMeasured] = useState<{ width: number; height: number } | null>(null);
  const [scrolled, setScrolled] = useState(0);
  const theme = useThemeVersion();
  const total = canvasSize(map, { cellPx, margin: CANVAS_MARGIN });
  const viewport = {
    width: Math.min(total.width, (measured ?? FIRST_VIEWPORT).width),
    height: Math.min(total.height, (measured ?? FIRST_VIEWPORT).height),
  };
  const pixelRatio = backingRatio(window.devicePixelRatio, viewport.width, viewport.height);

  useLayoutEffect(() => {
    const { clientWidth, clientHeight } = frame.current as HTMLDivElement;
    if (clientWidth === 0 || clientHeight === 0) return;
    if (clientWidth !== measured?.width || clientHeight !== measured?.height) {
      setMeasured({ width: clientWidth, height: clientHeight });
    }
  });

  useEffect(() => {
    const remeasure = () => setScrolled((count) => count + 1);
    window.addEventListener('resize', remeasure);
    return () => window.removeEventListener('resize', remeasure);
  }, []);

  useEffect(() => {
    const element = canvas.current as HTMLCanvasElement;
    const ctx = element.getContext('2d') as DrawContext | null;
    if (!ctx) return;
    const request = requestAnimationFrame(() => {
      if (palette.current?.theme !== theme) {
        palette.current = { theme, colours: readPalette(element.parentElement as HTMLElement) };
      }
      const scroller = frame.current as HTMLDivElement;
      drawMap(
        ctx,
        map,
        {
          cellPx,
          margin: CANVAS_MARGIN,
          pixelRatio,
          cursor,
          selection,
          scrollX: scroller.scrollLeft,
          scrollY: scroller.scrollTop,
          width: viewport.width,
          height: viewport.height,
        },
        palette.current.colours,
      );
    });
    return () => cancelAnimationFrame(request);
  }, [
    map,
    cellPx,
    cursor,
    selection,
    pixelRatio,
    theme,
    scrolled,
    viewport.width,
    viewport.height,
  ]);

  const bringIn = (cell: Cell) => {
    const scroller = frame.current as HTMLDivElement;
    const { width, height } = measured as { width: number; height: number };
    const near = CANVAS_MARGIN + cell.x * cellPx;
    const top = CANVAS_MARGIN + cell.y * cellPx;
    if (near < scroller.scrollLeft) scroller.scrollLeft = near - CANVAS_MARGIN;
    else if (near + cellPx > scroller.scrollLeft + width) {
      scroller.scrollLeft = near + cellPx + CANVAS_MARGIN - width;
    }
    if (top < scroller.scrollTop) scroller.scrollTop = top - CANVAS_MARGIN;
    else if (top + cellPx > scroller.scrollTop + height) {
      scroller.scrollTop = top + cellPx + CANVAS_MARGIN - height;
    }
  };

  useEffect(() => {
    if (cursor && measured) bringIn(cursor);
  }, [cursor, cellPx, measured]);

  useEffect(() => {
    if (!reveal || !measured) return;
    bringIn(reveal);
    (frame.current as HTMLDivElement).scrollIntoView({ block: 'nearest' });
  }, [reveal?.x, reveal?.y, cellPx, measured]);

  const toMapPoint = (event: PointerEvent): Point => {
    const rect = (canvas.current as HTMLCanvasElement).getBoundingClientRect();
    const scroller = frame.current as HTMLDivElement;
    return {
      x: event.clientX - rect.left + scroller.scrollLeft - CANVAS_MARGIN,
      y: event.clientY - rect.top + scroller.scrollTop - CANVAS_MARGIN,
    };
  };

  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0) return;
    touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    (event.currentTarget as HTMLCanvasElement).setPointerCapture(event.pointerId);
    if (touches.current.size > 1) {
      if (drawing.current !== null) props.onStrokeCancel();
      drawing.current = null;
      return;
    }
    drawing.current = event.pointerId;
    props.onStrokeStart(toMapPoint(event));
  };

  const onPointerMove = (event: PointerEvent) => {
    const before = touches.current.get(event.pointerId);
    if (!before) return;
    const now = { x: event.clientX, y: event.clientY };
    touches.current.set(event.pointerId, now);
    if (touches.current.size > 1) {
      const scroller = frame.current as HTMLDivElement;
      scroller.scrollLeft -= (now.x - before.x) / 2;
      scroller.scrollTop -= (now.y - before.y) / 2;
      return;
    }
    if (drawing.current === event.pointerId) props.onStrokeMove(toMapPoint(event));
  };

  const release = (event: PointerEvent, finished: boolean) => {
    if (!touches.current.delete(event.pointerId)) return;
    if (drawing.current !== event.pointerId) return;
    drawing.current = null;
    if (finished) props.onStrokeEnd();
    else props.onStrokeCancel();
  };

  return (
    <div class="map-frame" ref={frame} onScroll={() => setScrolled((count) => count + 1)}>
      <div class="map-spacer" style={{ width: `${total.width}px`, height: `${total.height}px` }}>
        {/* biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: "application" makes screen readers pass the arrow keys to the editor */}
        <canvas
          ref={canvas}
          class="map-canvas"
          width={Math.round(viewport.width * pixelRatio)}
          height={Math.round(viewport.height * pixelRatio)}
          style={{ width: `${viewport.width}px`, height: `${viewport.height}px` }}
          tabIndex={0}
          role="application"
          aria-label={label}
          aria-describedby={describedBy}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={(event) => release(event, true)}
          onPointerCancel={(event) => release(event, false)}
          onLostPointerCapture={(event) => release(event, false)}
          onKeyDown={props.onKeyDown}
          onFocus={props.onFocus}
          onBlur={props.onBlur}
        />
      </div>
    </div>
  );
}

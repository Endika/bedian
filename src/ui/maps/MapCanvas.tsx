import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { hoverEdge } from '../../application/board/editor/edgePreview';
import type { Selection } from '../../application/board/editor/entities';
import { ghostOf, type HeldProp } from '../../application/board/editor/propPicker';
import type { Point } from '../../application/board/editor/snapToEdge';
import type { ToolId } from '../../application/board/editor/tools';
import {
  fitView,
  type Inset,
  keepInReach,
  panBy,
  pinchView,
  revealCell,
  type Size,
  stepZoom,
  toMap,
  type View,
  wheelFactor,
  zoomBy,
  zoomKey,
} from '../../application/board/editor/viewport';
import { arrowPan } from '../../application/board/table/arrowPan';
import type { FogShade } from '../../application/board/table/fogShade';
import type { Cell, EdgeAddress } from '../../domain/board/edges';
import type { GridMap } from '../../domain/board/GridMap';
import {
  type BackgroundLayer,
  backingRatio,
  type DrawContext,
  type Palette,
  type Textures,
} from './drawContext';
import type { Portraits } from './drawTokens';
import { isDark, readPalette } from './palette';
import { createRenderer } from './renderer';
import { browserSurface, makeTextures } from './textures';
import { useMotionBudget, usePageVisible } from './useMotionBudget';
import { useThemeVersion } from './useThemeVersion';

/** Where the map sits until the frame has been measured: 32 px cells, 10 px in from the corner. */
export const FIRST_VIEW: View = { cellPx: 32, x: 10, y: 10 };
/** The window of the canvas until the frame has been measured. */
const FIRST_SCREEN: Size = { width: 1280, height: 800 };
/** Flickering lights are redrawn at most this often: 30 frames a second. */
const FLICKER_FRAME_MS = 1000 / 30;

/** How far a touch may travel, in pixels, and still be a tap. */
const TAP_SLOP = 6;

/** What a view-only canvas lets the table do with its pieces. Points are in map pixels. */
export type PieceHandlers = {
  /** Whether a piece is picked up at the point; if not, the drag moves the map. */
  grab(point: Point, pointerType: string, shift: boolean): boolean;
  drag(point: Point): void;
  drop(point: Point): void;
  cancel(): void;
  /** A touch that went nowhere and picked up nothing. */
  tap(point: Point): void;
};

export type MapCanvasProps = {
  map: GridMap;
  /** The picture under the grid once it has loaded, or null. */
  background: BackgroundLayer | null;
  /** The portraits of the tokens that have loaded, by the id of their stored file. */
  portraits?: Portraits | undefined;
  view: View;
  onView(view: View): void;
  /** The size of the canvas on the screen, once measured and each time it changes. */
  onScreen(size: Size): void;
  /** What floats over the edges of the canvas, so that fitting the map leaves it clear. */
  fitInset(): Inset;
  /**
   * The view to open with and to go back to when the canvas changes size, from the size it had (null
   * the first time), instead of the whole map fitted the first time and kept in reach afterwards;
   * null leaves that to the canvas.
   */
  startView?(size: Size, before: Size | null): View | null;
  label: string;
  describedBy: string;
  /** The fog over the map; keep the same object while it does not change. */
  fog?: FogShade | null;
  /**
   * The map is only looked at, as on the table: one finger or the mouse drags it, two fingers zoom, the
   * arrows pan, and none of what follows is used. Without it the canvas is the editor's: it draws.
   */
  viewOnly?: boolean;
  /** On a view-only canvas, pieces that can be dragged and touched; the editor never sets it. */
  pieces?: PieceHandlers;
  /** The arrows are the owner's, not the map's: they reach `onKeyDown` instead of panning. */
  takesArrows?: boolean;
  tool?: ToolId;
  /** The prop the prop tool has in hand, shown where the pointer would put it. */
  held?: HeldProp | null;
  /** The edges of the stroke in progress, shown as a preview with nodes at its ends. */
  run?: readonly EdgeAddress[] | undefined;
  cursor?: Cell | null;
  selection?: Selection | null;
  /** A cell to bring into view when it changes, such as the one just picked. */
  reveal?: Cell | null;
  /** Points are in map pixels: the origin is the top left corner of the map. */
  onStrokeStart?(point: Point): void;
  onStrokeMove?(point: Point): void;
  onStrokeEnd?(): void;
  onStrokeCancel?(): void;
  onKeyDown?(event: KeyboardEvent): void;
  onFocus?(): void;
  onBlur?(): void;
};

const NO_RUN: readonly EdgeAddress[] = [];

/** Whether the lights may flicker: only when the person has not asked for less motion. */
const motionAllowed = (): boolean =>
  window.matchMedia('(prefers-reduced-motion: no-preference)').matches;

/** A view on whole device pixels, so that the cached layers are copied without blur. */
const snapped = (view: View, ratio: number): View => ({
  cellPx: view.cellPx,
  x: Math.round(view.x * ratio) / ratio,
  y: Math.round(view.y * ratio) / ratio,
});

type Pan = { id: number; last: Point };
type Tap = { travelled: number };

/** The cell under a point in map pixels, if it is on the map. */
function cellAt(map: GridMap, at: Point, cellPx: number): Cell | null {
  const x = Math.floor(at.x / cellPx);
  const y = Math.floor(at.y / cellPx);
  return x < 0 || y < 0 || x >= map.width || y >= map.height ? null : { x, y };
}

/** The id of the topmost zone under a point in map pixels, if any. */
function zoneAt(map: GridMap, at: Point, cellPx: number): string | null {
  const cell = cellAt(map, at, cellPx);
  if (!cell) return null;
  const index = cell.y * map.width + cell.x;
  const under = map.zones.filter((zone) => zone.cells.includes(index));
  return under.at(-1)?.id ?? null;
}
type Pinch = { view: View; from: [Point, Point] };

/**
 * The drawing surface. The canvas is as big as the frame that shows it, and the map moves under it: the
 * wheel or a pinch zooms around the pointer, and Space with a drag, the middle button or two fingers pan.
 * One finger or the mouse draws; a second finger cancels the stroke. Redraws are asked for freely and done
 * once a frame; see `createRenderer` for what is cached.
 */
export function MapCanvas(props: MapCanvasProps) {
  const {
    map,
    background,
    portraits,
    view,
    label,
    describedBy,
    fog,
    viewOnly,
    tool = 'select',
    held = null,
    run = NO_RUN,
    cursor = null,
    selection = null,
    reveal = null,
  } = props;
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const drawing = useRef<number | null>(null);
  const pan = useRef<Pan | null>(null);
  const pinch = useRef<Pinch | null>(null);
  const holding = useRef(false);
  const tap = useRef<Tap | null>(null);
  const space = useRef({ held: false, panned: false });
  const paints = useRef<{ theme: number; palette: Palette; textures: Textures } | null>(null);
  const renderer = useMemo(() => createRenderer(browserSurface), []);
  const started = useRef(performance.now());
  const ambienceTime = useRef(0);
  const latest = useRef(props);
  latest.current = props;
  const [measured, setMeasured] = useState<Size | null>(null);
  const [resized, setResized] = useState(0);
  const [hover, setHover] = useState<EdgeAddress | null>(null);
  const [hoverZone, setHoverZone] = useState<string | null>(null);
  const [hoverCell, setHoverCell] = useState<Cell | null>(null);
  const [grabbing, setGrabbing] = useState(false);
  const [spaceDown, setSpaceDown] = useState(false);
  const theme = useThemeVersion();
  const screen = measured ?? FIRST_SCREEN;
  const pixelRatio = backingRatio(window.devicePixelRatio, screen.width, screen.height);
  const ghost = useMemo(
    () => (held && hoverCell ? ghostOf(map, held, hoverCell) : null),
    [map, held?.propId, held?.rotation, hoverCell?.x, hoverCell?.y],
  );
  const budget = useMotionBudget();
  const visible = usePageVisible();
  const animate =
    visible && motionAllowed() && map.lights.some((light) => light.flicker !== 'none');
  const moving = visible && budget.decision === 'animated' && map.ambience.length > 0;

  useEffect(() => {
    if (visible) budget.restartMeasure();
  }, [visible]);

  useLayoutEffect(() => {
    const { clientWidth, clientHeight } = frame.current as HTMLDivElement;
    if (clientWidth === 0 || clientHeight === 0) return;
    if (clientWidth === measured?.width && clientHeight === measured.height) return;
    const size = { width: clientWidth, height: clientHeight };
    setMeasured(size);
    props.onScreen(size);
    props.onView(
      props.startView?.(size, measured ?? null) ??
        (measured ? keepInReach(view, map, size) : fitView(map, size, props.fitInset())),
    );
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
    let request = 0;
    let last = Number.NEGATIVE_INFINITY;
    const paint = (now: number) => {
      if (paints.current?.theme !== theme) {
        const palette = readPalette(element.parentElement as HTMLElement);
        paints.current = { theme, palette, textures: makeTextures(ctx, browserSurface, palette) };
      }
      const { palette, textures } = paints.current;
      last = now;
      if (moving) ambienceTime.current = (now - started.current) / 1000;
      renderer.render(ctx, {
        map,
        view: snapped(view, pixelRatio),
        screen,
        pixelRatio,
        theme,
        palette,
        textures,
        dark: isDark(palette.ground),
        time: animate ? (now - started.current) / 1000 : null,
        ambienceTime: ambienceTime.current,
        overlay: { selection, cursor, tool, hover, run, zone: hoverZone, ghost },
        background,
        portraits,
        fog,
      });
      if (animate || moving) request = requestAnimationFrame(next);
    };
    const next = (now: number) => {
      if (moving) budget.frame(now);
      if (now - last >= FLICKER_FRAME_MS) paint(now);
      else request = requestAnimationFrame(next);
    };
    request = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(request);
  }, [
    map,
    background,
    portraits,
    fog,
    view,
    cursor,
    selection,
    tool,
    hover,
    hoverZone,
    ghost,
    run,
    pixelRatio,
    theme,
    resized,
    screen.width,
    screen.height,
    animate,
    moving,
  ]);

  useEffect(() => {
    const element = canvas.current as HTMLCanvasElement;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const now = latest.current;
      const zoomed = zoomBy(now.view, wheelFactor(event.deltaY, event.deltaMode), local(event));
      now.onView(keepInReach(zoomed, now.map, screen));
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, [screen.width, screen.height]);

  const bringIn = (cell: Cell) => {
    if (!measured) return;
    const next = revealCell(view, cell, measured, props.fitInset());
    if (next !== view) props.onView(next);
  };

  useEffect(() => {
    if (cursor) bringIn(cursor);
  }, [cursor, view.cellPx, measured]);

  useEffect(() => {
    if (!reveal) return;
    bringIn(reveal);
    (frame.current as HTMLDivElement).scrollIntoView({ block: 'nearest' });
  }, [reveal?.x, reveal?.y, view.cellPx, measured]);

  function local(event: MouseEvent): Point {
    const rect = (canvas.current as HTMLCanvasElement).getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  const toMapPoint = (event: PointerEvent): Point => toMap(view, local(event));

  /** The handlers of the latest render: a drag lasts across renders, and what it needs to know changes. */
  const pieces = () => latest.current.pieces as PieceHandlers;

  const onPointerDown = (event: PointerEvent) => {
    const target = event.currentTarget as HTMLCanvasElement;
    const point = local(event);
    if (event.button === 1 || (event.button === 0 && space.current.held)) {
      event.preventDefault();
      space.current.panned = true;
      pan.current = { id: event.pointerId, last: point };
      setGrabbing(true);
      target.setPointerCapture(event.pointerId);
      return;
    }
    if (event.button !== 0) return;
    pointers.current.set(event.pointerId, point);
    target.setPointerCapture(event.pointerId);
    setHover(null);
    setHoverCell(null);
    if (pointers.current.size > 1) {
      abandon();
      drawing.current = null;
      const [a, b] = [...pointers.current.values()] as [Point, Point];
      pinch.current = pointers.current.size === 2 ? { view, from: [a, b] } : null;
      return;
    }
    drawing.current = event.pointerId;
    if (!viewOnly) {
      props.onStrokeStart?.(toMapPoint(event));
      return;
    }
    holding.current =
      props.pieces?.grab(toMapPoint(event), event.pointerType, event.shiftKey) ?? false;
    tap.current = { travelled: 0 };
    setGrabbing(!holding.current);
  };

  /** What a second finger puts an end to: the stroke in progress, or the drag of the map. */
  const abandon = () => {
    if (drawing.current === null) return;
    if (holding.current) pieces().cancel();
    holding.current = false;
    if (viewOnly) setGrabbing(false);
    else props.onStrokeCancel?.();
  };

  const onPointerMove = (event: PointerEvent) => {
    const point = local(event);
    if (pan.current?.id === event.pointerId) {
      const { last } = pan.current;
      pan.current = { id: event.pointerId, last: point };
      props.onView(panBy(view, point.x - last.x, point.y - last.y, map, screen));
      return;
    }
    if (!pointers.current.has(event.pointerId)) {
      if (event.pointerType === 'touch' || viewOnly) return;
      const at = toMapPoint(event);
      setHover(hoverEdge(tool, at, { ...map, cellPx: view.cellPx }));
      setHoverZone(zoneAt(map, at, view.cellPx));
      setHoverCell(cellAt(map, at, view.cellPx));
      return;
    }
    const before = pointers.current.get(event.pointerId) as Point;
    pointers.current.set(event.pointerId, point);
    if (pointers.current.size > 1) {
      if (pinch.current) {
        const [a, b] = [...pointers.current.values()] as [Point, Point];
        const next = pinchView(pinch.current.view, pinch.current.from, [a, b]);
        props.onView(keepInReach(next, map, screen));
      }
      return;
    }
    if (drawing.current !== event.pointerId) return;
    if (!viewOnly) {
      props.onStrokeMove?.(toMapPoint(event));
      return;
    }
    if (holding.current) {
      pieces().drag(toMapPoint(event));
      return;
    }
    (tap.current as Tap).travelled += Math.hypot(point.x - before.x, point.y - before.y);
    props.onView(panBy(view, point.x - before.x, point.y - before.y, map, screen));
  };

  const release = (event: PointerEvent, finished: boolean) => {
    if (pan.current?.id === event.pointerId) {
      pan.current = null;
      setGrabbing(false);
      return;
    }
    if (!pointers.current.delete(event.pointerId)) return;
    if (pointers.current.size < 2) pinch.current = null;
    if (drawing.current !== event.pointerId) return;
    drawing.current = null;
    if (!viewOnly) {
      if (finished) props.onStrokeEnd?.();
      else props.onStrokeCancel?.();
      return;
    }
    setGrabbing(false);
    const held = holding.current;
    const { travelled } = tap.current as Tap;
    holding.current = false;
    tap.current = null;
    if (held) {
      if (finished) pieces().drop(toMapPoint(event));
      else pieces().cancel();
    } else if (finished && travelled <= TAP_SLOP) {
      props.pieces?.tap(toMapPoint(event));
    }
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === ' ' && !viewOnly) {
      event.preventDefault();
      if (!space.current.held) space.current = { held: true, panned: false };
      setSpaceDown(true);
      return;
    }
    const zoom = event.ctrlKey || event.metaKey || event.altKey ? null : zoomKey(event.key);
    if (zoom) {
      event.preventDefault();
      props.onView(
        zoom === 'fit'
          ? fitView(map, screen, props.fitInset())
          : keepInReach(stepZoom(view, zoom === 'in' ? 1 : -1, screen), map, screen),
      );
      return;
    }
    const step = viewOnly && !props.takesArrows ? arrowPan(event.key) : null;
    if (step) {
      event.preventDefault();
      props.onView(panBy(view, step.dx, step.dy, map, screen));
      return;
    }
    props.onKeyDown?.(event);
  };

  /** Space pans while it is held with a drag; let go without dragging, it is the key that uses the tool. */
  const onKeyUp = (event: KeyboardEvent) => {
    if (event.key !== ' ' || !space.current.held) return;
    const { panned } = space.current;
    space.current = { held: false, panned: false };
    setSpaceDown(false);
    if (!panned) props.onKeyDown?.(event);
  };

  return (
    <div
      class="map-frame"
      ref={frame}
      data-grab={grabbing ? 'grabbing' : spaceDown || viewOnly ? 'grab' : undefined}
    >
      {/* biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: "application" makes screen readers pass the arrow keys to the editor */}
      <canvas
        ref={canvas}
        class="map-canvas"
        width={Math.round(screen.width * pixelRatio)}
        height={Math.round(screen.height * pixelRatio)}
        style={{ width: `${screen.width}px`, height: `${screen.height}px` }}
        tabIndex={0}
        role="application"
        aria-label={label}
        aria-describedby={describedBy}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(event) => release(event, true)}
        onPointerCancel={(event) => release(event, false)}
        onLostPointerCapture={(event) => release(event, false)}
        onPointerLeave={() => {
          setHover(null);
          setHoverZone(null);
          setHoverCell(null);
        }}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
        onFocus={props.onFocus}
        onBlur={() => {
          space.current = { held: false, panned: false };
          setSpaceDown(false);
          props.onBlur?.();
        }}
      />
    </div>
  );
}

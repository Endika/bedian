import { useEffect, useRef } from 'preact/hooks';
import type { Selection } from '../../application/board/editor/entities';
import type { HeldProp } from '../../application/board/editor/propPicker';
import type { Point } from '../../application/board/editor/snapToEdge';
import type { ToolId } from '../../application/board/editor/tools';
import {
  type Inset,
  keepInReach,
  revealCell,
  type Size,
  type View,
  wheelFactor,
  zoomBy,
} from '../../application/board/editor/viewport';
import type { FogShade } from '../../application/board/table/fogShade';
import type { Cell, EdgeAddress } from '../../domain/board/edges';
import type { GridMap } from '../../domain/board/GridMap';
import { pointIn } from './canvas/pointIn';
import { useHover } from './canvas/useHover';
import { useKeys } from './canvas/useKeys';
import { usePainter } from './canvas/usePainter';
import { usePointers } from './canvas/usePointers';
import { useScreen } from './canvas/useScreen';
import type { BackgroundLayer } from './drawContext';
import type { Portraits } from './drawTokens';

/** Until the frame has been measured; in pixels. */
export const FIRST_VIEW: View = { cellPx: 32, x: 10, y: 10 };

/** Points are in map pixels. */
export type PieceHandlers = {
  /** False lets the drag move the map. */
  grab(point: Point, pointerType: string, shift: boolean): boolean;
  drag(point: Point): void;
  drop(point: Point): void;
  cancel(): void;
  /** A touch that did not move and picked up nothing. */
  tap(point: Point): void;
};

export type MapCanvasProps = {
  map: GridMap;
  /** Null until loaded. */
  background: BackgroundLayer | null;
  /** Keyed by stored file id. */
  portraits?: Portraits | undefined;
  view: View;
  onView(view: View): void;
  onScreen(size: Size): void;
  /** So that fitting the map leaves it clear of what floats over the edges. */
  fitInset(): Inset;
  /** The view on open and after a resize (`before` is null the first time); null leaves it to the canvas. */
  startView?(size: Size, before: Size | null): View | null;
  label: string;
  describedBy: string;
  /** Keep the same object while it does not change. */
  fog?: FogShade | null;
  /** Off for players, who are not shown the marks of the hidden lights. */
  whole?: boolean;
  /** One finger or the mouse drags, two zoom, arrows pan; without it the canvas is the editor and draws. */
  viewOnly?: boolean;
  /** Only on a view-only canvas. */
  pieces?: PieceHandlers;
  /** The arrows reach `onKeyDown` instead of panning. */
  takesArrows?: boolean;
  tool?: ToolId;
  held?: HeldProp | null;
  run?: readonly EdgeAddress[] | undefined;
  cursor?: Cell | null;
  selection?: Selection | null;
  /** Brought into view when it changes. */
  reveal?: Cell | null;
  /** Points are in map pixels from the top left corner of the map. */
  onStrokeStart?(point: Point): void;
  onStrokeMove?(point: Point): void;
  onStrokeEnd?(): void;
  onStrokeCancel?(): void;
  onKeyDown?(event: KeyboardEvent): void;
  onFocus?(): void;
  onBlur?(): void;
};

const NO_RUN: readonly EdgeAddress[] = [];

/** Wheel or pinch zooms; Space-drag, middle button or two fingers pan; a second finger cancels the stroke. See `createRenderer` for caching. */
export function MapCanvas(props: MapCanvasProps) {
  const {
    map,
    background,
    portraits,
    view,
    label,
    describedBy,
    fog,
    whole = true,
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
  const latest = useRef(props);
  latest.current = props;
  const sized = useScreen(frame, props);
  const { measured, screen, pixelRatio } = sized;
  const hover = useHover(map, tool, view.cellPx);
  const keys = useKeys(props, screen);
  const pointers = usePointers(canvas, props, latest, screen, keys.space, hover);
  usePainter(canvas, sized, {
    map,
    background,
    portraits,
    view,
    whole,
    fog,
    tool,
    held,
    run,
    cursor,
    selection,
    hover,
  });

  useEffect(() => {
    const element = canvas.current as HTMLCanvasElement;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const now = latest.current;
      const zoomed = zoomBy(
        now.view,
        wheelFactor(event.deltaY, event.deltaMode),
        pointIn(canvas, event),
      );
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

  return (
    <div
      class="map-frame"
      ref={frame}
      data-grab={pointers.grabbing ? 'grabbing' : keys.spaceDown || viewOnly ? 'grab' : undefined}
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
        onPointerDown={pointers.onPointerDown}
        onPointerMove={pointers.onPointerMove}
        onPointerUp={(event) => pointers.release(event, true)}
        onPointerCancel={(event) => pointers.release(event, false)}
        onLostPointerCapture={(event) => pointers.release(event, false)}
        onPointerLeave={hover.leave}
        onKeyDown={keys.onKeyDown}
        onKeyUp={keys.onKeyUp}
        onFocus={props.onFocus}
        onBlur={() => {
          keys.letGo();
          props.onBlur?.();
        }}
      />
    </div>
  );
}

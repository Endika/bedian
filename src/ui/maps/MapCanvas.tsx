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

/** Where the map sits until the frame has been measured: 32 px cells, 10 px in from the corner. */
export const FIRST_VIEW: View = { cellPx: 32, x: 10, y: 10 };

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

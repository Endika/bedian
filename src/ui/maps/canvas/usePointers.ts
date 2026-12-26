import type { RefObject } from 'preact';
import { useRef, useState } from 'preact/hooks';
import type { Point } from '../../../application/board/editor/snapToEdge';
import {
  keepInReach,
  panBy,
  pinchView,
  type Size,
  toMap,
  type View,
} from '../../../application/board/editor/viewport';
import type { MapCanvasProps, PieceHandlers } from '../MapCanvas';
import { pointIn } from './pointIn';
import type { Hover } from './useHover';

/** How far a touch may travel, in pixels, and still be a tap. */
const TAP_SLOP = 6;

type Pan = { id: number; last: Point };
type Tap = { travelled: number };
type Pinch = { view: View; from: [Point, Point] };

/** What the fingers and the mouse do on the canvas: draw, drag a piece or the map, touch, and zoom with two fingers. */
export function usePointers(
  canvas: RefObject<HTMLCanvasElement | null>,
  props: MapCanvasProps,
  latest: RefObject<MapCanvasProps>,
  screen: Size,
  space: RefObject<{ held: boolean; panned: boolean }>,
  hover: Hover,
) {
  const { map, view, viewOnly } = props;
  const pointers = useRef(new Map<number, Point>());
  const drawing = useRef<number | null>(null);
  const pan = useRef<Pan | null>(null);
  const pinch = useRef<Pinch | null>(null);
  const holding = useRef(false);
  const tap = useRef<Tap | null>(null);
  const [grabbing, setGrabbing] = useState(false);

  const toMapPoint = (event: PointerEvent): Point => toMap(view, pointIn(canvas, event));

  /** The handlers of the latest render: a drag lasts across renders, and what it needs to know changes. */
  const pieces = () => latest.current.pieces as PieceHandlers;

  const onPointerDown = (event: PointerEvent) => {
    const target = event.currentTarget as HTMLCanvasElement;
    const point = pointIn(canvas, event);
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
    hover.press();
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
    const point = pointIn(canvas, event);
    if (pan.current?.id === event.pointerId) {
      const { last } = pan.current;
      pan.current = { id: event.pointerId, last: point };
      props.onView(panBy(view, point.x - last.x, point.y - last.y, map, screen));
      return;
    }
    if (!pointers.current.has(event.pointerId)) {
      if (event.pointerType === 'touch' || viewOnly) return;
      hover.over(toMapPoint(event));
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

  return { grabbing, onPointerDown, onPointerMove, release };
}

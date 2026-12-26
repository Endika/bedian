import type { RefObject } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ImagePoint, ImageSize } from '../../../application/board/editor/calibration';
import {
  fitImage,
  type ImageView,
  panImage,
  pinchImage,
  scaleLimits,
  toImagePoint,
  zoomImage,
} from '../../../application/board/editor/imageView';
import { type Size, wheelFactor } from '../../../application/board/editor/viewport';

/** Used until the frame has been measured. */
const FIRST_BOX: Size = { width: 800, height: 520 };

type Pair = readonly [ImagePoint, ImagePoint];

export function useImageView(
  image: ImageSize,
  frame: RefObject<HTMLDivElement | null>,
  canvas: RefObject<HTMLCanvasElement | null>,
) {
  /** Once the person zooms or pans, a resize keeps their view. */
  const touched = useRef(false);
  const [measured, setMeasured] = useState<Size | null>(null);
  /** Each window resize repaints the canvas. */
  const [resized, setResized] = useState(0);
  const [view, setView] = useState<ImageView>(() => fitImage(image, FIRST_BOX));
  const screen = measured ?? FIRST_BOX;
  const limits = scaleLimits(image, screen);
  const latest = useRef({ view, limits });
  latest.current = { view, limits };
  const centre = { x: screen.width / 2, y: screen.height / 2 };

  useLayoutEffect(() => {
    const { clientWidth, clientHeight } = frame.current as HTMLDivElement;
    if (clientWidth === 0 || clientHeight === 0) return;
    if (clientWidth === measured?.width && clientHeight === measured.height) return;
    const size = { width: clientWidth, height: clientHeight };
    setMeasured(size);
    if (!measured || !touched.current) {
      setView(fitImage(image, size));
    } else {
      const kept = toImagePoint(view, centre);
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

  const pointOf = (event: MouseEvent): ImagePoint => {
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
        zoomImage(now.view, wheelFactor(event.deltaY, event.deltaMode), pointOf(event), now.limits),
      );
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, []);

  return {
    view,
    screen,
    resized,
    pointOf,
    /** From a canvas point to a picture point. */
    onImage: (point: ImagePoint) => toImagePoint(latest.current.view, point),
    middle: () => toImagePoint(view, centre),
    zoom(factor: number) {
      touched.current = true;
      setView(zoomImage(view, factor, centre, limits));
    },
    fit() {
      touched.current = false;
      setView(fitImage(image, screen));
    },
    pan(from: ImagePoint, to: ImagePoint) {
      touched.current = true;
      setView((now) => panImage(now, to.x - from.x, to.y - from.y, image, screen));
    },
    pinch(start: ImageView, from: Pair, to: Pair) {
      touched.current = true;
      setView(pinchImage(start, from, to, latest.current.limits));
    },
  };
}

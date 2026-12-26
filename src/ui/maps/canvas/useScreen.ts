import type { RefObject } from 'preact';
import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import { fitView, keepInReach, type Size } from '../../../application/board/editor/viewport';
import { backingRatio } from '../drawContext';
import type { MapCanvasProps } from '../MapCanvas';

/** Used until the frame has been measured. */
const FIRST_SCREEN: Size = { width: 1280, height: 800 };

export function useScreen(frame: RefObject<HTMLDivElement | null>, props: MapCanvasProps) {
  const { map, view } = props;
  const [measured, setMeasured] = useState<Size | null>(null);
  const [resized, setResized] = useState(0);
  const screen = measured ?? FIRST_SCREEN;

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

  return {
    /** Null until the frame has been measured. */
    measured,
    screen,
    pixelRatio: backingRatio(window.devicePixelRatio, screen.width, screen.height),
    /** A window resize may leave the canvas blank. */
    resized,
  };
}

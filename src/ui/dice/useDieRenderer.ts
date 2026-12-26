import { useEffect, useRef, useState } from 'preact/hooks';
import type { DieRenderer } from '../../application/dice/dieScene';

export type LoadRenderer = (canvas: HTMLCanvasElement) => Promise<DieRenderer>;

const loadThree: LoadRenderer = async (canvas) => {
  const { createThreeDie } = await import('./three/createThreeDie');
  return createThreeDie(canvas);
};

type Inputs = {
  active: boolean;
  /** With reduced motion the die is flat and nothing is loaded. */
  reduced: boolean;
  /** The GPU context is given back after the fade, as a browser keeps only a few. */
  gone: boolean;
  loadRenderer: LoadRenderer | undefined;
};

export function useDieRenderer({ active, reduced, gone, loadRenderer = loadThree }: Inputs) {
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [generation, setGeneration] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<DieRenderer | null>(null);
  const loading = useRef(false);
  const mounted = useRef(true);
  const noCanvas = reduced || failed;

  // Loaded once and never cancelled by a change of state: an early failed roll must not leave the next ones without a renderer.
  useEffect(() => {
    const element = canvas.current;
    if (!active || noCanvas || loading.current || !element) return;
    loading.current = true;
    loadRenderer(element).then(
      (made) => {
        if (!mounted.current) {
          made.dispose();
          return;
        }
        renderer.current = made;
        setReady(true);
      },
      () => {
        if (mounted.current) setFailed(true);
      },
    );
  }, [active, noCanvas, loadRenderer, generation]);

  useEffect(() => {
    if (!gone || !renderer.current) return;
    renderer.current.dispose();
    renderer.current = null;
    loading.current = false;
    setReady(false);
    setGeneration((count) => count + 1);
  }, [gone]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      renderer.current?.dispose();
      renderer.current = null;
    };
  }, []);

  useEffect(() => {
    const element = canvas.current;
    const current = renderer.current;
    if (!ready || !current || !element) return;
    const syncSize = () => {
      if (element.clientWidth > 0 && element.clientHeight > 0) {
        current.resize(element.clientWidth, element.clientHeight);
      }
    };
    syncSize();
    if (typeof ResizeObserver !== 'function') return;
    const observer = new ResizeObserver(syncSize);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ready]);

  /** `generation` keys the canvas: each renderer needs its own. */
  return { canvas, renderer, ready, noCanvas, generation };
}

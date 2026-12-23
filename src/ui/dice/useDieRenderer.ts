import { useEffect, useRef, useState } from 'preact/hooks';
import type { DieRenderer } from '../../application/dice/dieScene';

export type LoadRenderer = (canvas: HTMLCanvasElement) => Promise<DieRenderer>;

const loadThree: LoadRenderer = async (canvas) => {
  const { createThreeDie } = await import('./three/createThreeDie');
  return createThreeDie(canvas);
};

type Inputs = {
  /** There is a die to draw. */
  active: boolean;
  /** The die is drawn flat for whoever asks for less motion, and nothing is loaded. */
  reduced: boolean;
  /** The last roll has faded: the GPU context is given back, as a browser keeps only a few, and the next roll makes a new one. */
  gone: boolean;
  loadRenderer: LoadRenderer | undefined;
};

/** The renderer of the 3D die on its own canvas: it is loaded on first use, follows the size of the canvas and is freed when it is no longer needed. */
export function useDieRenderer({ active, reduced, gone, loadRenderer = loadThree }: Inputs) {
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [generation, setGeneration] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<DieRenderer | null>(null);
  const loading = useRef(false);
  const mounted = useRef(true);
  const noCanvas = reduced || failed;

  // Loaded once, and never cancelled by a change of state: a roll that fails early must not
  // leave the next ones without a renderer.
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

  /** `generation` is the key of the canvas: each renderer has one of its own. */
  return { canvas, renderer, ready, noCanvas, generation };
}

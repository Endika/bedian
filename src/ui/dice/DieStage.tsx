import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { type DieSides, isDieSides } from '../../application/dice/dieFaces';
import {
  type DieRenderer,
  type FrameLoop,
  playRoll,
  playShake,
  stageDiceFor,
} from '../../application/dice/dieScene';
import type { OpenRoll } from '../../application/dice/RollMessage';
import { FlatDie } from './FlatDie';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';

export type LoadRenderer = (canvas: HTMLCanvasElement) => Promise<DieRenderer>;

const loadThree: LoadRenderer = async (canvas) => {
  const { createThreeDie } = await import('./three/createThreeDie');
  return createThreeDie(canvas);
};

const browserLoop: FrameLoop = {
  request: (callback) => requestAnimationFrame(callback),
  cancel: (id) => cancelAnimationFrame(id),
};

type DieStageProps = {
  /** The roll to play, or null while there is none. A sealed roll is never played: its face is not known to others. */
  roll: OpenRoll | null;
  /** The server has not answered yet: the die shakes. */
  waiting: boolean;
  /** The sides of the die that shakes while waiting. */
  waitingSides: number;
  /** The die has landed and the result may be shown. */
  onSettled(): void;
  loadRenderer?: LoadRenderer;
  loop?: FrameLoop;
};

export function DieStage({
  roll,
  waiting,
  waitingSides,
  onSettled,
  loadRenderer = loadThree,
  loop = browserLoop,
}: DieStageProps) {
  const reduced = usePrefersReducedMotion();
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [landedId, setLandedId] = useState<string | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<DieRenderer | null>(null);
  const loading = useRef(false);
  const mounted = useRef(true);
  const settled = useRef(onSettled);
  settled.current = onSettled;

  const dice = useMemo(() => (roll ? stageDiceFor(roll.result.dice, roll.animSeed) : []), [roll]);
  const shakeSides: DieSides | null = isDieSides(waitingSides) ? waitingSides : null;
  const noCanvas = reduced || failed;
  const flat = noCanvas || (roll !== null && dice.length === 0) || (waiting && shakeSides === null);
  const active = waiting || roll !== null;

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
  }, [active, noCanvas, loadRenderer]);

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

  useEffect(() => {
    const current = renderer.current;
    if (!ready || !current || flat) return;
    if (roll) {
      return playRoll(current, dice, loop, () => {
        setLandedId(roll.id);
        settled.current();
      });
    }
    if (waiting && shakeSides !== null) return playShake(current, shakeSides, loop);
  }, [ready, flat, roll, dice, waiting, shakeSides, loop]);

  const main = roll?.result.dice.find((die) => !die.discarded) ?? roll?.result.dice[0];
  const label = roll ? String(main?.value ?? roll.result.total) : null;

  return (
    <div class="stage">
      {noCanvas ? null : (
        // biome-ignore lint/a11y/noAriaHiddenOnFocusable: the canvas is decoration and never takes focus
        <canvas ref={canvas} class="stage-canvas" aria-hidden="true" hidden={flat} />
      )}
      {flat && (roll || waiting) ? (
        <FlatDie
          key={roll?.id ?? 'waiting'}
          sides={roll ? (main?.sides ?? waitingSides) : waitingSides}
          label={label}
          onSettled={roll ? onSettled : undefined}
        />
      ) : null}
      {!flat && roll && landedId === roll.id ? (
        <p class="stage-readout" aria-hidden="true">
          {label}
        </p>
      ) : null}
      {!roll && !waiting ? <p class="stage-idle">La mesa espera tu tirada.</p> : null}
    </div>
  );
}

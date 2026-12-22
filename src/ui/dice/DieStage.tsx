import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { type DieSides, isDieSides } from '../../application/dice/dieFaces';
import {
  type DieFrame,
  type DieRenderer,
  type FrameLoop,
  mainDie,
  playRoll,
  playShake,
  projectDie,
  stageDiceFor,
} from '../../application/dice/dieScene';
import type { OpenRoll } from '../../application/dice/RollMessage';
import type { RollerPiece } from '../../application/dice/rollerToken';
import { FLAIR_LABELS, rollFlair } from '../../application/dice/rollFlair';
import type { Portraits } from '../board/usePortraits';
import { DieToken } from './DieToken';
import { FlatDie } from './FlatDie';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';

/** How long the result stays over the board once the die has landed, and how long it then takes to fade. */
export const LINGER_MS = 1800;
export const FADE_MS = 500;

const FALLBACK_ASPECT = 1.5;
const SPARKS = 12;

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
  /** Over the board instead of a block of its own: transparent, it fades once the result has been seen. */
  overlay?: boolean;
  /** The colour id of the die that shakes while the server answers. */
  waitingColor?: string | null;
  /** The colour id of the roller of the roll that is played; the default die when absent. */
  color?: string | null;
  /** The piece of the roller, that travels with the die while it moves. */
  piece?: RollerPiece | null;
  /** The pictures of the tokens, by their key; a piece whose picture is not there shows its initial. */
  portraits?: Portraits | undefined;
  /** Whether a throw scrolls the page to the die, which only the roll of this person's own hand does. */
  bringIntoView?: boolean;
  loadRenderer?: LoadRenderer;
  loop?: FrameLoop;
};

export function DieStage({
  roll,
  waiting,
  waitingSides,
  onSettled,
  overlay = false,
  waitingColor = null,
  color = null,
  piece = null,
  portraits,
  bringIntoView = true,
  loadRenderer = loadThree,
  loop = browserLoop,
}: DieStageProps) {
  const reduced = usePrefersReducedMotion();
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [landedId, setLandedId] = useState<string | null>(null);
  const [fadingId, setFadingId] = useState<string | null>(null);
  const [goneId, setGoneId] = useState<string | null>(null);
  const [generation, setGeneration] = useState(0);
  const tokenEl = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<DieRenderer | null>(null);
  const loading = useRef(false);
  const mounted = useRef(true);
  const settled = useRef(onSettled);
  settled.current = onSettled;

  const dice = useMemo(
    () => (roll ? stageDiceFor(roll.result.dice, roll.animSeed, color) : []),
    [roll, color],
  );
  const shakeSides: DieSides | null = isDieSides(waitingSides) ? waitingSides : null;
  const noCanvas = reduced || failed;
  const flat = noCanvas || (roll !== null && dice.length === 0) || (waiting && shakeSides === null);
  // Once the overlay has faded the GPU context is given back: a browser keeps only a few, and the next roll makes a new one.
  const gone = overlay && roll !== null && goneId === roll.id;
  const active = (waiting || roll !== null) && !gone;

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

  const followDie = (frames: readonly DieFrame[]) => {
    const element = tokenEl.current;
    if (!element) return;
    const frame = frames[0] as DieFrame;
    const box = canvas.current;
    const aspect =
      box && box.clientWidth > 0 && box.clientHeight > 0
        ? box.clientWidth / box.clientHeight
        : FALLBACK_ASPECT;
    const at = projectDie(frame.position, aspect);
    element.style.left = `${at.x * 100}%`;
    element.style.top = `${at.y * 100}%`;
    element.style.visibility = 'visible';
  };
  const follow = useRef(followDie);
  follow.current = followDie;

  useEffect(() => {
    const current = renderer.current;
    if (!ready || !current || flat) return;
    const onFrame = (frames: readonly DieFrame[]) => follow.current(frames);
    if (roll) {
      return playRoll(
        current,
        dice,
        loop,
        () => {
          setLandedId(roll.id);
          settled.current();
        },
        onFrame,
      );
    }
    if (waiting && shakeSides !== null) {
      return playShake(current, shakeSides, loop, waitingColor, onFrame);
    }
  }, [ready, flat, roll, dice, waiting, shakeSides, waitingColor, loop]);

  // The tray is under the board: a roll started from there brings the die into sight.
  const throwing = overlay && bringIntoView && (waiting || roll !== null);
  useEffect(() => {
    if (!throwing || typeof root.current?.scrollIntoView !== 'function') return;
    root.current.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
  }, [throwing, roll?.id, reduced]);

  const landed = roll !== null && landedId === roll.id;
  useEffect(() => {
    if (!overlay || !roll || landedId !== roll.id) return;
    const { id } = roll;
    const fade = setTimeout(() => setFadingId(id), LINGER_MS);
    const gone = setTimeout(() => setGoneId(id), LINGER_MS + FADE_MS);
    return () => {
      clearTimeout(fade);
      clearTimeout(gone);
    };
  }, [overlay, roll, landedId]);

  const main = roll ? mainDie(roll.result.dice) : undefined;
  const label = roll ? String(main?.value ?? roll.result.total) : null;
  const flair = landed && roll ? rollFlair(roll.result.dice) : null;
  const visible = !overlay || waiting || (roll !== null && !gone);

  return (
    <div
      ref={root}
      class={overlay ? 'die-overlay' : 'stage'}
      hidden={!visible}
      data-fading={overlay && roll !== null && fadingId === roll.id ? 'true' : undefined}
      data-flair={flair ?? undefined}
    >
      {noCanvas ? null : (
        // biome-ignore lint/a11y/noAriaHiddenOnFocusable: the canvas is decoration and never takes focus
        <canvas
          key={generation}
          ref={canvas}
          class="stage-canvas"
          aria-hidden="true"
          hidden={flat}
        />
      )}
      {piece && !flat && (roll || waiting) ? (
        <DieToken
          piece={piece}
          picture={piece.face === null ? undefined : portraits?.get(piece.face)}
          elementRef={tokenEl}
        />
      ) : null}
      {flat && (roll || waiting) ? (
        <FlatDie
          key={roll?.id ?? 'waiting'}
          sides={roll ? (main?.sides ?? waitingSides) : waitingSides}
          label={label}
          onSettled={
            roll
              ? () => {
                  setLandedId(roll.id);
                  settled.current();
                }
              : undefined
          }
        />
      ) : null}
      {!flat && landed ? (
        <p class="stage-readout" aria-hidden="true">
          {label}
        </p>
      ) : null}
      {overlay ? (
        <p class="die-flair-label" role="status">
          {flair ? FLAIR_LABELS[flair] : ''}
        </p>
      ) : null}
      {flair === 'critical' && !reduced ? <Sparks /> : null}
      {!overlay && !roll && !waiting ? <p class="stage-idle">La mesa espera tu tirada.</p> : null}
    </div>
  );
}

/** Gold sparks that fly out from the middle, each one on its own heading. */
function Sparks() {
  return (
    <div class="die-sparks" aria-hidden="true">
      {Array.from({ length: SPARKS }, (_, index) => (
        <span key={index} style={{ '--angle': `${(360 / SPARKS) * index}deg` }} />
      ))}
    </div>
  );
}

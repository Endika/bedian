import { useEffect, useRef, useState } from 'preact/hooks';
import type { Frame } from '../../application/effects/effectPlan';
import { dieSound, playAll } from '../../application/effects/soundCues';
import type { GameEvent } from '../../application/gamelog/GameEvent';
import { EffectLayer } from '../board/EffectLayer';
import { usePrefersReducedMotion } from '../dice/usePrefersReducedMotion';
import { PageHeader } from '../layout/PageHeader';
import { useServices } from '../services/ServicesProvider';
import { SoundSettings } from '../table/SoundSettings';
import { useEffectSettings } from '../table/useEffectSettings';
import { DEMO_TOKENS, DEMOS, MAP } from './effectDemos';
import './effectsDevPanel.css';

const CELL_PX = 56;
const SEQUENCE_GAP_MS = 1700;

const frame = {
  tokens: DEMO_TOKENS.map(({ tokenId, x, y }) => ({ id: tokenId, x, y, size: 1 })),
  fog: null,
  whole: true,
  bounds: MAP,
  view: { cellPx: CELL_PX, x: 0, y: 0 },
} satisfies Frame & { view: { cellPx: number; x: number; y: number } };

const noop = () => {};

/** The effect layer of the table over a fixed board, fed with the same lines a fight writes. */
export function EffectsDevPanel() {
  const { sound } = useServices();
  const { settings } = useEffectSettings();
  const reduced = usePrefersReducedMotion();
  const [fresh, setFresh] = useState<readonly GameEvent[]>([]);
  const [running, setRunning] = useState(false);
  const seq = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const play = (id: string) => {
    const demo = DEMOS.find((candidate) => candidate.id === id);
    if (demo === undefined) return;
    const lines = demo.lines(seq.current + 1);
    seq.current += lines.length;
    setFresh(lines);
  };

  const stop = () => {
    for (const timer of timers.current) clearTimeout(timer);
    timers.current = [];
    setRunning(false);
  };

  const playAllInOrder = () => {
    stop();
    setRunning(true);
    DEMOS.forEach(({ id }, index) => {
      timers.current.push(setTimeout(() => play(id), index * SEQUENCE_GAP_MS));
    });
    timers.current.push(setTimeout(() => setRunning(false), DEMOS.length * SEQUENCE_GAP_MS));
  };

  useEffect(() => stop, []);

  const rollDie = async (face: number) => {
    await sound.unlock();
    playAll(sound, dieSound(20, face, settings));
  };

  const calm = reduced || settings.calm;

  return (
    <div class="fx-dev">
      <PageHeader
        title="Efectos de combate"
        lead="Solo en desarrollo: cada animación y su sonido, tal como los dibuja la mesa."
      />
      <div class="fx-dev-settings">
        <SoundSettings />
        <p>
          Movimiento: <strong>{calm ? 'versión quieta' : 'completo'}</strong>
          {reduced ? ' (el sistema pide menos movimiento)' : null}
          {' · '}Sonido:{' '}
          <strong>
            {settings.muted ? 'silenciado' : `${Math.round(settings.volume * 100)} %`}
          </strong>
        </p>
        <p class="fx-dev-hint">
          El volumen y la versión quieta se cambian en el botón «Sonido» de arriba, el mismo de la
          mesa; el movimiento reducido, en los ajustes del sistema.
        </p>
      </div>
      <div class="fx-dev-actions">
        <button class="button" type="button" onClick={playAllInOrder} disabled={running}>
          Repetir todos
        </button>
        {running ? (
          <button class="button button-quiet" type="button" onClick={stop}>
            Parar
          </button>
        ) : null}
      </div>
      <div
        class="fx-dev-board"
        style={{ width: `${MAP.width * CELL_PX}px`, height: `${MAP.height * CELL_PX}px` }}
      >
        {DEMO_TOKENS.map(({ tokenId, name, x, y, css }) => (
          <span
            key={tokenId}
            class={`fx-dev-token fx-dev-${css}`}
            style={{
              left: `${x * CELL_PX}px`,
              top: `${y * CELL_PX}px`,
              width: `${CELL_PX}px`,
              height: `${CELL_PX}px`,
            }}
          >
            {name}
          </span>
        ))}
        <EffectLayer frame={frame} fresh={fresh} asGm={true} held={false} told={noop} />
      </div>
      <p class="fx-dev-hint">
        Arquera (izquierda) dispara y lanza el área; Guerrero ataca cuerpo a cuerpo al Orco.
      </p>
      <h2>Efectos</h2>
      <div class="fx-dev-actions">
        {DEMOS.map(({ id, label }) => (
          <button key={id} class="button button-quiet" type="button" onClick={() => play(id)}>
            {label}
          </button>
        ))}
      </div>
      <h2>Dado</h2>
      <p class="fx-dev-hint">
        El dado 3D no forma parte de la capa de efectos: aquí solo suena lo que suena al asentarse.
      </p>
      <div class="fx-dev-actions">
        <button class="button button-quiet" type="button" onClick={() => rollDie(20)}>
          d20: crítico natural (20)
        </button>
        <button class="button button-quiet" type="button" onClick={() => rollDie(1)}>
          d20: pifia (1)
        </button>
      </div>
    </div>
  );
}

import { useMemo, useState } from 'preact/hooks';
import { faceKey } from '../../application/assets/portraitFace';
import type { Size } from '../../application/board/editor/viewport';
import { bubbleText } from '../../application/board/table/speechBubbles';
import type { OpenRoll } from '../../application/dice/RollMessage';
import type { SoundPlayer } from '../../application/effects/SoundPlayer';
import { dieSound, playAll } from '../../application/effects/soundCues';
import { SHOWCASE } from '../../application/showcase/scenes';
import type { Scene, ShowcaseLine } from '../../application/showcase/script';
import type { Tint } from '../../application/table/speakers';
import type { Cell } from '../../domain/board/edges';
import { EffectLayer } from '../board/EffectLayer';
import { SecretOverlay } from '../board/SecretOverlay';
import { SpeechBubbles } from '../board/SpeechBubbles';
import { usePortraits } from '../board/usePortraits';
import { DieStage } from '../dice/DieStage';
import type { LoadRenderer } from '../dice/useDieRenderer';
import { usePrefersReducedMotion } from '../dice/usePrefersReducedMotion';
import { Icon } from '../layout/icons';
import { FIRST_VIEW, MapCanvas } from '../maps/MapCanvas';
import { usePageVisible } from '../maps/useMotionBudget';
import { ServicesProvider, useServices } from '../services/ServicesProvider';
import '../board/tableBoard.css';
import '../dice/dice.css';
import '../maps/maps.css';
import { useEffectSettings } from '../table/useEffectSettings';
import { useOnScreen } from './useOnScreen';
import { useShowcase } from './useShowcase';
import './showcase.css';

const NO_INSET = { top: 0, right: 0, bottom: 0, left: 0 };
const NO_CELLS: readonly Cell[] = [];
const noop = () => {};
const SILENCE: SoundPlayer = { unlock: async () => {}, play: noop };

const tintOf = (scene: Scene, id: string): Tint => {
  const heroes = scene.map.tokens.filter(({ side }) => side === 'party');
  const place = heroes.findIndex((token) => token.id === id);
  return place === -1 ? 'gm' : `${place + 1}`;
};

const nameOf = (scene: Scene, id: string): string | undefined =>
  scene.map.tokens.find((token) => token.id === id)?.label;

function Line({ scene, line }: { scene: Scene; line: ShowcaseLine }) {
  if (line.kind === 'check') {
    return (
      <p>
        {line.text} {line.verdict}
      </p>
    );
  }
  if (line.kind === 'master') return <p>Máster: {line.text}</p>;
  return (
    <p>
      {nameOf(scene, line.by)}: {line.text}
      {line.tag ? ` ${line.tag}.` : null}
    </p>
  );
}

function Board({
  scene,
  playing: { frame, fresh, roll, landed, land, turn },
  loadRenderer,
}: {
  scene: Scene;
  playing: ReturnType<typeof useShowcase>;
  loadRenderer: LoadRenderer | undefined;
}) {
  const [screen, setScreen] = useState<Size>({ width: 0, height: 0 });
  const { sound } = useServices();
  const { settings } = useEffectSettings();
  const portraits = usePortraits(scene.map.tokens.map(faceKey));
  const { map, fog, marks, voice } = frame;
  const view = screen.width === 0 ? FIRST_VIEW : { cellPx: screen.width / map.width, x: 0, y: 0 };
  const tokenOf = (id: string | undefined) => map.tokens.find((token) => token.id === id);
  const speaker = tokenOf(voice?.by);
  const roller = tokenOf(frame.roll?.by);
  const tag = (landed ? frame.roll : voice)?.tag;
  // Only a die on the board lands, so there is a roll whenever this runs.
  const onSettled = () => {
    for (const { sides, value } of (roll as OpenRoll).result.dice)
      playAll(sound, dieSound(sides, value, settings));
    land();
  };
  const speakers = { ofToken: (id: string) => ({ tint: tintOf(scene, id), you: false }) };
  return (
    <>
      <MapCanvas
        viewOnly
        map={map}
        background={null}
        portraits={portraits}
        fog={fog}
        view={view}
        onView={noop}
        onScreen={setScreen}
        fitInset={() => NO_INSET}
        label=""
        describedBy=""
      />
      <SecretOverlay view={view} marks={marks} focus={NO_CELLS} />
      <EffectLayer
        frame={{ tokens: map.tokens, fog, whole: true, bounds: map, view }}
        fresh={fresh}
        asGm
        held={false}
        told={noop}
      />
      <SpeechBubbles
        bubbles={
          voice && speaker
            ? [
                {
                  bubble: {
                    key: `showcase-${turn}`,
                    tokenId: speaker.id,
                    text: bubbleText(voice.text),
                    until: 0,
                  },
                  token: speaker,
                },
              ]
            : []
        }
        speakers={speakers}
        view={view}
        screen={screen}
      />
      <DieStage
        overlay
        roll={roll}
        waiting={false}
        waitingSides={20}
        onSettled={onSettled}
        piece={roller ? { label: roller.label, side: roller.side, face: faceKey(roller) } : null}
        portraits={portraits}
        bringIntoView={false}
        {...(loadRenderer ? { loadRenderer } : {})}
      />
      {tag ? <p class="showcase-tag">{tag}</p> : null}
    </>
  );
}

/**
 * Short examples of a game, played by the board, the fog, the effects, the dice and the bubbles of the table from a fixed
 * script, with no server. They stop off the screen, and start stopped for who asks for less motion. What moves is
 * hidden from a screen reader, which reads the whole scene as text instead.
 */
export function Showcase({ loadRenderer }: { loadRenderer?: LoadRenderer }) {
  const services = useServices();
  const still = usePrefersReducedMotion();
  const [playing, setPlaying] = useState(!still);
  const [loud, setLoud] = useState(false);
  const { ref, onScreen } = useOnScreen<HTMLElement>();
  const visible = usePageVisible();
  const example = useShowcase(SHOWCASE, playing && onScreen && visible, still);
  const { scene: at, pick } = example;
  const scene = SHOWCASE[at] as Scene;
  const heard = useMemo(
    () => (loud ? services : { ...services, sound: SILENCE }),
    [services, loud],
  );
  return (
    <figure class="turn showcase" ref={ref}>
      <div class="showcase-moving showcase-board" aria-hidden="true" inert>
        <ServicesProvider services={heard}>
          <Board key={scene.id} scene={scene} playing={example} loadRenderer={loadRenderer} />
        </ServicesProvider>
      </div>
      <div class="visually-hidden">
        {scene.beats.map(({ line }, index) => (
          <Line key={index} scene={scene} line={line} />
        ))}
      </div>
      <div class="showcase-controls">
        <div class="showcase-buttons">
          <button
            class="icon-button"
            type="button"
            aria-label={playing ? 'Pausar' : 'Reproducir'}
            title={playing ? 'Pausar' : 'Reproducir'}
            onClick={() => setPlaying(!playing)}
          >
            <Icon name={playing ? 'pause' : 'play'} />
          </button>
          <button
            class="icon-button"
            type="button"
            aria-label="Sonido"
            title={loud ? 'Silenciar' : 'Activar el sonido'}
            aria-pressed={loud}
            onClick={() => {
              if (!loud) void services.sound.unlock();
              setLoud(!loud);
            }}
          >
            <Icon name={loud ? 'sound' : 'muted'} />
          </button>
        </div>
        <fieldset class="showcase-buttons">
          <legend class="visually-hidden">Escena</legend>
          {SHOWCASE.map(({ id, name }, index) => (
            <button
              key={id}
              class="button button-quiet"
              type="button"
              aria-pressed={index === at}
              onClick={() => pick(index)}
            >
              {name}
            </button>
          ))}
        </fieldset>
      </div>
      <figcaption>Ejemplo ilustrativo.</figcaption>
    </figure>
  );
}

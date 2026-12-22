import { useMemo, useState } from 'preact/hooks';
import { faceKey } from '../../application/assets/portraitFace';
import type { Size } from '../../application/board/editor/viewport';
import { bubbleText } from '../../application/board/table/speechBubbles';
import type { SoundPlayer } from '../../application/effects/SoundPlayer';
import { SHOWCASE } from '../../application/showcase/scenes';
import type { Scene, ShowcaseFrame, ShowcaseLine } from '../../application/showcase/script';
import type { Tint } from '../../application/table/speakers';
import { EffectLayer } from '../board/EffectLayer';
import { SpeechBubbles } from '../board/SpeechBubbles';
import { usePortraits } from '../board/usePortraits';
import { usePrefersReducedMotion } from '../dice/usePrefersReducedMotion';
import { FIRST_VIEW, MapCanvas } from '../maps/MapCanvas';
import { usePageVisible } from '../maps/useMotionBudget';
import { ServicesProvider, useServices } from '../services/ServicesProvider';
import '../board/tableBoard.css';
import '../maps/maps.css';
import { useOnScreen } from './useOnScreen';
import { useShowcase } from './useShowcase';
import './showcase.css';

const NO_INSET = { top: 0, right: 0, bottom: 0, left: 0 };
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
      <p class="turn-roll">
        <span class="d20" data-outcome={line.outcome} aria-hidden="true">
          <span class="d20-face">{line.natural}</span>
        </span>
        <span>
          {line.text} <strong>{line.verdict}</strong>
        </span>
      </p>
    );
  }
  const voice = line.kind === 'voice';
  return (
    <p
      class={voice ? 'turn-line turn-you' : 'turn-line'}
      data-tint={voice ? tintOf(scene, line.by) : 'gm'}
    >
      <span class="turn-who">{voice ? nameOf(scene, line.by) : 'Máster'}</span>
      {line.text}
    </p>
  );
}

function Board({
  scene,
  frame,
  fresh,
}: {
  scene: Scene;
  frame: ShowcaseFrame;
  fresh: ReturnType<typeof useShowcase>['fresh'];
}) {
  const [screen, setScreen] = useState<Size>({ width: 0, height: 0 });
  const portraits = usePortraits(scene.map.tokens.map(faceKey));
  const { map, fog, lines } = frame;
  const view = screen.width === 0 ? FIRST_VIEW : { cellPx: screen.width / map.width, x: 0, y: 0 };
  const last = lines.at(-1);
  const speaker =
    last?.kind === 'voice' ? map.tokens.find((token) => token.id === last.by) : undefined;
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
      <EffectLayer
        frame={{ tokens: map.tokens, fog, whole: true, bounds: map, view }}
        fresh={fresh}
        asGm
        held={false}
        told={noop}
      />
      <SpeechBubbles
        bubbles={
          last && speaker
            ? [
                {
                  bubble: {
                    key: `${scene.id}-${lines.length}`,
                    tokenId: speaker.id,
                    text: bubbleText(last.text),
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
    </>
  );
}

/**
 * Short examples of a game, played by the board, the fog, the effects and the bubbles of the table from a fixed
 * script, with no server. They stop off the screen, and start stopped for who asks for less motion. What moves is
 * hidden from a screen reader, which reads the whole scene as text instead.
 */
export function Showcase() {
  const services = useServices();
  const still = usePrefersReducedMotion();
  const [playing, setPlaying] = useState(!still);
  const [loud, setLoud] = useState(false);
  const { ref, onScreen } = useOnScreen<HTMLElement>();
  const visible = usePageVisible();
  const {
    scene: at,
    frame,
    fresh,
    pick,
  } = useShowcase(SHOWCASE, playing && onScreen && visible, still);
  const scene = SHOWCASE[at] as Scene;
  const heard = useMemo(
    () => (loud ? services : { ...services, sound: SILENCE }),
    [services, loud],
  );
  return (
    <figure class="turn showcase" ref={ref}>
      <div class="showcase-moving" aria-hidden="true" inert>
        <div class="showcase-board">
          <ServicesProvider services={heard}>
            <Board key={scene.id} scene={scene} frame={frame} fresh={fresh} />
          </ServicesProvider>
        </div>
        <div class="showcase-lines">
          {frame.lines.map((line, index) => (
            <Line key={index} scene={scene} line={line} />
          ))}
        </div>
      </div>
      <div class="visually-hidden">
        {scene.beats.map(({ line }, index) => (
          <Line key={index} scene={scene} line={line} />
        ))}
      </div>
      <div class="showcase-controls">
        <div class="showcase-buttons">
          <button class="button button-quiet" type="button" onClick={() => setPlaying(!playing)}>
            {playing ? 'Pausar' : 'Reproducir'}
          </button>
          <button
            class="button button-quiet"
            type="button"
            aria-pressed={loud}
            onClick={() => {
              if (!loud) void services.sound.unlock();
              setLoud(!loud);
            }}
          >
            Sonido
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

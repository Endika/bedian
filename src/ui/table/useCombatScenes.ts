import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { planScene } from '../../application/effects/effectPlan';
import type { Plan } from '../../application/effects/plan/Plan';
import {
  admit,
  EMPTY_QUEUE,
  enqueue,
  holdFor,
  type SceneQueue,
  waitFor,
} from '../../application/effects/sceneQueue';
import { scenesOf } from '../../application/effects/scenes';
import { type Playable, playAll, soundOf } from '../../application/effects/soundCues';
import type { GameEvent } from '../../application/gamelog/GameEvent';
import type { BoardFrame } from '../board/boardFrame';
import { usePrefersReducedMotion } from '../dice/usePrefersReducedMotion';
import { useServices } from '../services/ServicesProvider';
import { useEffectSettings } from './useEffectSettings';
import { useSoundUnlock } from './useSoundUnlock';

/** A scene being played: the plan, and a number that tells it from the others. */
export type Play = { key: number; plan: Plan };

/** How long a scene stays after its time, so that the last frame is never cut. */
const LINGER_MS = 150;

export type SceneSource = {
  /** The events that arrived while the person was looking. */
  fresh: readonly GameEvent[];
  /** Whether the person looks from the game master's place. */
  asGm: boolean;
  /** Whether something holds the next scene back, such as a die in the air. */
  held: boolean;
  /** The blow of these scenes has landed, or they will not be played: the chat may tell them. */
  told(ids: readonly string[]): void;
};

/**
 * The fights of the table as the board plays them, while the board is on screen: the scenes of
 * the lines that arrive from now on, never of those that came before. A scene is planned when it
 * starts, from the tokens in view at that moment; it never holds back a button, a turn or the chat.
 * Each scene brings its sounds, played once it is drawn.
 */
export function useCombatScenes({ fresh, asGm, held, told }: SceneSource, frame: BoardFrame) {
  const { sound } = useServices();
  const { settings } = useEffectSettings();
  useSoundUnlock();
  const calm = usePrefersReducedMotion() || settings.calm;
  const [plays, setPlays] = useState<readonly Play[]>([]);
  const queue = useRef<SceneQueue>(EMPTY_QUEUE);
  const shown = useRef(frame);
  shown.current = frame;
  const taken = useRef(fresh.at(-1)?.seq ?? 0);
  const keys = useRef(0);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const next = useRef<ReturnType<typeof setTimeout> | null>(null);
  const owed = useRef<Playable[]>([]);
  const latest = useRef({ calm, held, told, settings });
  latest.current = { calm, held, told, settings };

  const later = (run: () => void, ms: number) => {
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      run();
    }, ms);
    timers.current.add(timer);
  };

  const pump = useCallback(() => {
    if (next.current !== null) clearTimeout(next.current);
    next.current = null;
    const now = Date.now();
    for (
      let turn = admit(queue.current, now, latest.current.held);
      turn !== null;
      turn = admit(queue.current, now, latest.current.held)
    ) {
      queue.current = turn.queue;
      const plan = planScene(turn.scene, shown.current, {
        calm: latest.current.calm,
        short: turn.short,
      });
      if (plan === null) {
        latest.current.told([turn.scene.id]);
        continue;
      }
      queue.current = holdFor(queue.current, now, plan.gap);
      keys.current += 1;
      const key = keys.current;
      setPlays((live) => [...live, { key, plan }]);
      const { id } = turn.scene;
      later(() => latest.current.told([id]), plan.impactAt);
      owed.current.push(...soundOf(plan, turn.short, latest.current.settings));
      later(
        () => setPlays((live) => live.filter((play) => play.key !== key)),
        plan.length + LINGER_MS,
      );
    }
    const wait = waitFor(queue.current, now);
    if (wait !== null && !latest.current.held) next.current = setTimeout(pump, wait);
  }, [sound]);

  useEffect(() => {
    const news = fresh.filter((event) => event.seq > taken.current);
    const last = news.at(-1);
    if (last === undefined) return;
    taken.current = last.seq;
    const waiting = queue.current.waiting;
    const scenes = scenesOf(news, asGm);
    queue.current = enqueue(queue.current, scenes);
    const kept = new Set(queue.current.waiting);
    const dropped = [...waiting, ...scenes].filter((scene) => !kept.has(scene));
    if (dropped.length > 0) latest.current.told(dropped.map(({ id }) => id));
    pump();
  }, [fresh]);

  // The sounds wait for the drawing to be on the screen, so that none comes before what it goes with.
  useEffect(() => {
    playAll(sound, owed.current);
    owed.current = [];
  }, [plays, sound]);

  useEffect(pump, [held]);

  useEffect(
    () => () => {
      if (next.current !== null) clearTimeout(next.current);
      for (const timer of timers.current) clearTimeout(timer);
    },
    [],
  );

  return plays;
}

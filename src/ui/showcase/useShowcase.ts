import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { GameEvent } from '../../application/gamelog/GameEvent';
import { framesOf, type Scene, type ShowcaseFrame } from '../../application/showcase/script';

type Moment = { scene: number; frame: number };

const eventsOf = ({ fight }: ShowcaseFrame, after: number): readonly GameEvent[] =>
  fight.map((content, index) => ({
    seq: after + index + 1,
    actor: { kind: 'ai_gm' },
    visibility: 'all',
    createdAt: new Date(0).toISOString(),
    content,
  }));

/**
 * The examples of the home page, one moment after another and one scene after another, without end, while `running`.
 * With `still` they open on their last moment, with everything said, and nothing moves until it is asked for.
 */
export function useShowcase(scenes: readonly Scene[], running: boolean, still: boolean) {
  const frames = useMemo(() => scenes.map(framesOf), [scenes]);
  const lastOf = (scene: number) => (frames[scene] as readonly ShowcaseFrame[]).length - 1;
  const [at, setAt] = useState<Moment>(() => ({ scene: 0, frame: still ? lastOf(0) : 0 }));
  const [fresh, setFresh] = useState<readonly GameEvent[]>([]);
  const seq = useRef(0);
  const frame = frames[at.scene]?.[at.frame] as ShowcaseFrame;

  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(
      () =>
        setAt(
          at.frame < lastOf(at.scene)
            ? { ...at, frame: at.frame + 1 }
            : { scene: (at.scene + 1) % scenes.length, frame: 0 },
        ),
      frame.ms,
    );
    return () => clearTimeout(timer);
  }, [at, running]);

  useEffect(() => {
    const events = eventsOf(frame, seq.current);
    seq.current += events.length;
    setFresh(events);
  }, [at]);

  return {
    scene: at.scene,
    frame,
    fresh,
    pick: (scene: number) => setAt({ scene, frame: running ? 0 : lastOf(scene) }),
  };
}

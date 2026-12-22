import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { OpenRoll } from '../../application/dice/RollMessage';
import type { GameEvent } from '../../application/gamelog/GameEvent';
import {
  framesOf,
  type Scene,
  type ShowcaseFrame,
  stillOf,
} from '../../application/showcase/script';

/** `turn` tells apart the moments that come round again. */
type Moment = { scene: number; frame: number; turn: number };

const eventsOf = ({ fight }: ShowcaseFrame, after: number): readonly GameEvent[] =>
  fight.map((content, index) => ({
    seq: after + index + 1,
    actor: { kind: 'ai_gm' },
    visibility: 'all',
    createdAt: new Date(0).toISOString(),
    content,
  }));

/** The roll of the script as the die of the table takes it, with its face already decided. */
const rollOf = ({ roll }: ShowcaseFrame, turn: number): OpenRoll | null =>
  roll && {
    id: `showcase-${turn}`,
    campaignId: '',
    actorId: '',
    actorTokenId: roll.by,
    spec: '1d20',
    purpose: '',
    result: {
      dice: [{ term: 0, sides: 20, value: roll.natural, discarded: false }],
      total: roll.natural,
      success: null,
      hit: null,
    },
    animSeed: turn,
    visibility: 'public',
    commitment: null,
    salt: null,
    source: 'server',
    createdAt: '',
  };

/**
 * The examples of the home page, one moment after another and one scene after another, without end, while `running`.
 * A roll waits for its die to land. With `still` they open on one telling moment, and nothing moves until it is asked for.
 */
export function useShowcase(scenes: readonly Scene[], running: boolean, still: boolean) {
  const frames = useMemo(() => scenes.map(framesOf), [scenes]);
  const framesIn = (scene: number) => frames[scene] as readonly ShowcaseFrame[];
  const [at, setAt] = useState<Moment>(() => ({
    scene: 0,
    frame: still ? stillOf(framesIn(0)) : 0,
    turn: 0,
  }));
  const [fresh, setFresh] = useState<readonly GameEvent[]>([]);
  const [landedAt, setLandedAt] = useState<number | null>(null);
  const seq = useRef(0);
  const frame = framesIn(at.scene)[at.frame] as ShowcaseFrame;
  const roll = useMemo(() => rollOf(frame, at.turn), [at]);
  const landed = landedAt === at.turn;
  const ready = roll === null || landed;
  const go = (scene: number, next: number) => setAt({ scene, frame: next, turn: at.turn + 1 });

  useEffect(() => {
    if (!running || !ready) return;
    const timer = setTimeout(
      () =>
        at.frame < framesIn(at.scene).length - 1
          ? go(at.scene, at.frame + 1)
          : go((at.scene + 1) % scenes.length, 0),
      frame.ms,
    );
    return () => clearTimeout(timer);
  }, [at, running, ready]);

  useEffect(() => {
    const events = eventsOf(frame, seq.current);
    seq.current += events.length;
    setFresh(events);
  }, [at]);

  return {
    scene: at.scene,
    turn: at.turn,
    frame,
    fresh,
    roll,
    landed,
    land: () => setLandedAt(at.turn),
    pick: (scene: number) => go(scene, running ? 0 : stillOf(framesIn(scene))),
  };
}

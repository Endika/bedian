import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { type Scene, scenesOf, struckIn } from '../../application/effects/scenes';
import type { GameEvent } from '../../application/gamelog/GameEvent';

/** A scene that is stuck must not keep the chat quiet. */
export const HOLD_CAP_MS = 4000;

const NONE: ReadonlySet<string> = new Set();

function landedOn(scenes: readonly Scene[]): ReadonlyMap<string, number> {
  const counts = new Map<string, number>();
  for (const id of scenes.flatMap(struckIn)) counts.set(id, (counts.get(id) ?? 0) + 1);
  return counts;
}

type Source = {
  fresh: readonly GameEvent[];
  asGm: boolean;
  /** When the board is not on screen, nothing is held. */
  active: boolean;
};

/** Only the chat lines wait; the fight, the turns and the buttons do not. */
export function useSceneHold({ fresh, asGm, active }: Source) {
  const [told, setTold] = useState<ReadonlySet<string>>(NONE);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const timed = useRef(new Set<string>());
  const scenes = useMemo(() => scenesOf(fresh, asGm), [fresh, asGm]);

  const tell = useCallback((ids: readonly string[]) => {
    setTold((held) => (ids.every((id) => held.has(id)) ? held : new Set([...held, ...ids])));
  }, []);

  useEffect(() => {
    for (const { id } of scenes) {
      if (timed.current.has(id)) continue;
      timed.current.add(id);
      const timer = setTimeout(() => {
        timers.current.delete(timer);
        tell([id]);
      }, HOLD_CAP_MS);
      timers.current.add(timer);
    }
  }, [scenes, tell]);

  useEffect(
    () => () => {
      for (const timer of timers.current) clearTimeout(timer);
    },
    [],
  );

  return useMemo(() => {
    const waiting: readonly Scene[] = active ? scenes.filter(({ id }) => !told.has(id)) : [];
    return {
      /** Line numbers. */
      withheld: new Set(waiting.flatMap(({ seqs }) => seqs)) as ReadonlySet<number>,
      /** By roll id: a die has to wait for them or step aside. */
      waiting: new Set(
        waiting.filter(({ kind }) => kind === 'attack').map(({ id }) => id),
      ) as ReadonlySet<string>,
      /** Blows landed on each creature since the start of the table. */
      landed: landedOn(scenes.filter(({ id }) => told.has(id))),
      tell,
    };
  }, [active, scenes, told, tell]);
}

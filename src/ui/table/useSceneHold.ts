import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { type Scene, scenesOf, struckIn } from '../../application/effects/scenes';
import type { GameEvent } from '../../application/gamelog/GameEvent';

/** How long the chat waits for the board to tell a fight, at most: a scene that is stuck must not keep the chat quiet. */
export const HOLD_CAP_MS = 4000;

const NONE: ReadonlySet<string> = new Set();

function landedOn(scenes: readonly Scene[]): ReadonlyMap<string, number> {
  const counts = new Map<string, number>();
  for (const id of scenes.flatMap(struckIn)) counts.set(id, (counts.get(id) ?? 0) + 1);
  return counts;
}

type Source = {
  /** The events that arrived while the person was looking. */
  fresh: readonly GameEvent[];
  /** Whether the person looks from the game master's place. */
  asGm: boolean;
  /** Whether the board is on screen to tell the fights; when it is not, nothing is held. */
  active: boolean;
};

/**
 * The lines of the fights that the board has yet to tell: the chat shows each one when its blow lands,
 * or after at most `HOLD_CAP_MS`, whichever comes first. Only the lines of the chat wait; the fight,
 * the turns and the buttons do not.
 */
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
      /** The numbers of the lines that wait. */
      withheld: new Set(waiting.flatMap(({ seqs }) => seqs)) as ReadonlySet<number>,
      /** The attacks that wait, by their roll: they are what a die has to wait for or step aside for. */
      waiting: new Set(
        waiting.filter(({ kind }) => kind === 'attack').map(({ id }) => id),
      ) as ReadonlySet<string>,
      /** How many blows have landed on each creature: the scenes that were told, from the start of the table. */
      landed: landedOn(scenes.filter(({ id }) => told.has(id))),
      /** The blow of these scenes has landed, or they will not be played. */
      tell,
    };
  }, [active, scenes, told, tell]);
}

import type { Scene } from './scenes';

/** How many scenes wait their turn; of more, the newest are kept and the rest are left to the chat. */
export const MAX_WAITING = 8;

/** The scenes that wait, and from when the next one may start. */
export type SceneQueue = { waiting: readonly Scene[]; openAt: number };

export const EMPTY_QUEUE: SceneQueue = { waiting: [], openAt: 0 };

export function enqueue(queue: SceneQueue, scenes: readonly Scene[]): SceneQueue {
  return { ...queue, waiting: [...queue.waiting, ...scenes].slice(-MAX_WAITING) };
}

/** Whether `other` is a creature that falls from the blow of `scene`, which goes on with it and does not crowd it. */
function followsFrom(scene: Scene, other: Scene): boolean {
  if (other.kind !== 'fall') return false;
  if (scene.kind === 'attack') return scene.target?.tokenId === other.who.tokenId;
  return scene.kind === 'area' && scene.hits.some(({ who }) => who.tokenId === other.who.tokenId);
}

/**
 * The scene that starts now, if one may: its turn has come and nothing holds it. It is short when another
 * waits behind it, other than the fall of a creature it strikes, which is the end of the same blow.
 */
export type Admission = { scene: Scene; short: boolean; queue: SceneQueue };

export function admit(queue: SceneQueue, now: number, held: boolean): Admission | null {
  const [scene, ...rest] = queue.waiting;
  if (scene === undefined || held || now < queue.openAt) return null;
  return {
    scene,
    short: rest.some((other) => !followsFrom(scene, other)),
    queue: { ...queue, waiting: rest },
  };
}

/** The next scene may not start until `gap` milliseconds after `now`. */
export const holdFor = (queue: SceneQueue, now: number, gap: number): SceneQueue => ({
  ...queue,
  openAt: now + gap,
});

/** How long until the next scene may start, or null when none waits. */
export const waitFor = (queue: SceneQueue, now: number): number | null =>
  queue.waiting.length === 0 ? null : Math.max(0, queue.openAt - now);

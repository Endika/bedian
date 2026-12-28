import type { Scene } from './scenes';

export const MAX_WAITING = 8;

/** `openAt`: when the next may start. */
export type SceneQueue = { waiting: readonly Scene[]; openAt: number };

export const EMPTY_QUEUE: SceneQueue = { waiting: [], openAt: 0 };

export function enqueue(queue: SceneQueue, scenes: readonly Scene[]): SceneQueue {
  return { ...queue, waiting: [...queue.waiting, ...scenes].slice(-MAX_WAITING) };
}

/** A creature felled by the scene's blow, or that saves against it, goes on with it and does not crowd it. */
function followsFrom(scene: Scene, other: Scene): boolean {
  if (other.kind === 'shield') return scene.seqs.includes(other.seqs[0] as number);
  if (other.kind !== 'fall') return false;
  if (scene.kind === 'attack') return scene.target?.tokenId === other.who.tokenId;
  return scene.kind === 'area' && scene.hits.some(({ who }) => who.tokenId === other.who.tokenId);
}

/** Short when another waits behind, unless the same blow causes it. */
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

export const holdFor = (queue: SceneQueue, now: number, gap: number): SceneQueue => ({
  ...queue,
  openAt: now + gap,
});

export const waitFor = (queue: SceneQueue, now: number): number | null =>
  queue.waiting.length === 0 ? null : Math.max(0, queue.openAt - now);

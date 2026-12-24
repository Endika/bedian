import type { MoveToolDeps } from '../../src/server/ai/moveTool';

/** The hands of an AI at a table with no doors to open and no combat. */
export const noDoors: Pick<MoveToolDeps, 'openDoors' | 'combats'> = {
  openDoors: async () => ({ ok: false, error: 'unavailable' }),
  combats: { current: async () => null },
};

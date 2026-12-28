import type { ToolRunnerDeps } from '../../src/server/ai/gmToolRunner';

/** The hands of an AI at a table with no doors to open, no creature to bring in and no combat. */
export const noDoors: Pick<
  ToolRunnerDeps,
  'changeMap' | 'combats' | 'creatureCalled' | 'placeMany' | 'checks' | 'casters'
> = {
  changeMap: async () => ({ ok: false, error: 'unavailable' }),
  creatureCalled: async () => null,
  placeMany: async () => ({ ok: false, error: 'unavailable' }),
  combats: { current: async () => null },
  casters: { ready: async () => ({ ok: false, error: 'not_direct' }) },
  checks: { of: async () => new Map() },
};

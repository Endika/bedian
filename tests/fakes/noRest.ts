import type { ToolRunnerDeps } from '../../src/server/ai/gmToolRunner';

/** A table that cannot rest: the game master's rest is refused as the server refuses a campaign it does not know. */
export const noRest: ToolRunnerDeps['rest'] = async () => ({ ok: false, error: 'unavailable' });

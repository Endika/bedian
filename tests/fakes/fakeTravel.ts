import type { ToolRunnerDeps } from '../../src/server/ai/gmToolRunner';

/** A table with no dossier: every place is unknown, so a tool that travels is refused. */
export const noTravel: ToolRunnerDeps['travel'] = async () => ({
  ok: false,
  error: 'place_not_found',
});

export const noBoardYet: ToolRunnerDeps['boardOfPlace'] = async () => null;

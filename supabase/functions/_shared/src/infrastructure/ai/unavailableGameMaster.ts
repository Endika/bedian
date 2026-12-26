// Generated from src/infrastructure/ai/unavailableGameMaster.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { GameMasterAI } from '../../application/ai/GameMasterAI.ts';

export function createUnavailableGameMaster(
  log: (code: string) => void,
  reason: string,
): GameMasterAI {
  return {
    async takeTurn() {
      log(reason);
      return { ok: false, error: 'unavailable' };
    },
  };
}

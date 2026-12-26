import type { GameMasterAI } from '../../application/ai/GameMasterAI';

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

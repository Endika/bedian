// Generated from src/infrastructure/ai/unavailableTextModel.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { TextModel } from '../../application/ai/TextModel.ts';

export function createUnavailableTextModel(log: (code: string) => void, reason: string): TextModel {
  return {
    async complete() {
      log(reason);
      return { ok: false, error: 'unavailable' };
    },
  };
}

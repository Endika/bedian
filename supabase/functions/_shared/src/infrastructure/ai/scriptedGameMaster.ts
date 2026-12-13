// Generated from src/infrastructure/ai/scriptedGameMaster.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type {
  AiErrorCode,
  GameMasterAI,
  GameMasterRequest,
  GameMasterResult,
  GameMasterTurn,
} from '../../application/ai/GameMasterAI.ts';
import type { RawToolCall } from '../../application/ai/gmTools.ts';

export type ScriptedStep =
  | { narration?: unknown; toolCalls?: RawToolCall[] }
  | { error: AiErrorCode };

export type ScriptedGameMaster = GameMasterAI & {
  /** Every request received so far, in order. */
  readonly requests: readonly GameMasterRequest[];
};

const SCRIPTED_MODEL = 'scripted';

const CLOSING_TEXT = 'The scene falls quiet.';

const noUsage = () => ({
  inputTokens: 0,
  outputTokens: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  model: SCRIPTED_MODEL,
});

/**
 * A game master that answers from a script: one step per turn, in order, and then a fixed closing
 * turn with no tools. It spends nothing and calls no one.
 */
export function createScriptedGameMaster(script: readonly ScriptedStep[]): ScriptedGameMaster {
  const requests: GameMasterRequest[] = [];
  return {
    requests,
    async takeTurn(request): Promise<GameMasterResult> {
      const step = script[requests.length];
      requests.push(request);
      if (step === undefined) {
        const closing: GameMasterTurn = {
          narration: [{ kind: 'narration', text: CLOSING_TEXT }],
          toolCalls: [],
          usage: noUsage(),
        };
        return { ok: true, turn: closing };
      }
      if ('error' in step) return { ok: false, error: step.error };
      return {
        ok: true,
        turn: {
          narration: step.narration ?? [],
          toolCalls: step.toolCalls ?? [],
          usage: noUsage(),
        },
      };
    },
  };
}

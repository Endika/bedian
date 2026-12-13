// Generated from src/application/ai/GameMasterAI.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { GmTool, RawToolCall } from './gmTools.ts';

export type AiErrorCode = 'unavailable' | 'out_of_budget' | 'invalid_reply' | 'timeout';

/** A piece of what the model reads. `cacheable` marks a stable prefix that may be reused between turns. */
export type ContextBlock = {
  kind: 'rules' | 'scene' | 'turns';
  content: string;
  cacheable: boolean;
};

export type GameMasterRequest = {
  context: readonly ContextBlock[];
  tools: readonly GmTool[];
};

export type TokenUsage = {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  /** Opaque id of the model that answered. */
  model: string;
};

/** What the model answered, before the code has checked it: narration blocks and tool calls both go through validation. */
export type GameMasterTurn = {
  narration: unknown;
  toolCalls: RawToolCall[];
  usage: TokenUsage;
};

export type GameMasterResult =
  | { ok: true; turn: GameMasterTurn }
  | { ok: false; error: AiErrorCode };

export interface GameMasterAI {
  takeTurn(request: GameMasterRequest): Promise<GameMasterResult>;
}

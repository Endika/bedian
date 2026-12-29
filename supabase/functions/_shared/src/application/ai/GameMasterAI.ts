// Generated from src/application/ai/GameMasterAI.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { GmTool, RawToolCall } from './toolSpec.ts';

export type AiErrorCode = 'unavailable' | 'out_of_budget' | 'invalid_reply' | 'timeout';

export type ContextBlock = {
  kind: 'rules' | 'scene' | 'turns';
  content: string;
  cacheable: boolean;
};

export type TurnRole = 'gm' | 'companion';

/** A code with no text of the model in it. */
export type NarrationRead =
  | 'tool'
  | 'aside'
  | 'json'
  | 'fence'
  | 'slice'
  | 'slice+rest'
  | 'object'
  | 'prose'
  | 'empty'
  | 'refused:unparsed'
  | 'refused:not_json';

export type GameMasterRequest = {
  role: TurnRole;
  context: readonly ContextBlock[];
  tools: readonly GmTool[];
  /** Nothing else is left to do in the turn: answer with the narration. */
  mustTell?: boolean;
};

export type TokenUsage = {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  model: string;
};

export type GameMasterTurn = {
  narration: unknown;
  read?: NarrationRead;
  toolCalls: RawToolCall[];
  usage: TokenUsage;
};

export type GameMasterResult =
  { ok: true; turn: GameMasterTurn } | { ok: false; error: AiErrorCode };

export interface GameMasterAI {
  takeTurn(request: GameMasterRequest): Promise<GameMasterResult>;
}

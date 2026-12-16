// Generated from src/application/ai/GameMasterAI.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { GmTool, RawToolCall } from './gmTools.ts';

export type AiErrorCode = 'unavailable' | 'out_of_budget' | 'invalid_reply' | 'timeout';

/** A piece of what the model reads. `cacheable` marks a stable prefix that may be reused between turns. */
export type ContextBlock = {
  kind: 'rules' | 'scene' | 'turns';
  content: string;
  cacheable: boolean;
};

/** Who the model plays in a turn: the game master reads the dossier, a companion is one of the party. */
export type TurnRole = 'gm' | 'companion';

/**
 * How a text reply was read into blocks, as a code with no text of the model in it: the list as it
 * was, in a code fence, cut out of the text, a lone block, prose that is the narration, or a refusal
 * with its reason.
 */
export type NarrationRead =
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
  /** Decides how strictly the text of the reply is read. */
  role: TurnRole;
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
  /** How the narration was read from a text, for the adapters that read one. */
  read?: NarrationRead;
  toolCalls: RawToolCall[];
  usage: TokenUsage;
};

export type GameMasterResult =
  | { ok: true; turn: GameMasterTurn }
  | { ok: false; error: AiErrorCode };

export interface GameMasterAI {
  takeTurn(request: GameMasterRequest): Promise<GameMasterResult>;
}

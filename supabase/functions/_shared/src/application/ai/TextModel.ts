// Generated from src/application/ai/TextModel.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AiErrorCode, TokenUsage } from './GameMasterAI.ts';

/** What a model is asked in plain text: the instructions, and what changes with each call. */
export type TextRequest = { system: string; user: string };

/** Which spend cap a refused call ran into. */
export type BudgetScope = 'daily' | 'monthly';

export type TextResult =
  | { ok: true; text: string; usage: TokenUsage }
  | { ok: false; error: AiErrorCode; scope?: BudgetScope };

/** A model that answers a prompt with text, for the jobs that need no tools. */
export interface TextModel {
  complete(request: TextRequest): Promise<TextResult>;
}

import type { AiErrorCode, TokenUsage } from './GameMasterAI';

export type TextRequest = { system: string; user: string };

export type BudgetScope = 'daily' | 'monthly';

export type TextResult =
  | { ok: true; text: string; usage: TokenUsage }
  | { ok: false; error: AiErrorCode; scope?: BudgetScope };

export interface TextModel {
  complete(request: TextRequest): Promise<TextResult>;
}

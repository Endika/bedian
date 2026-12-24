// Generated from src/application/ai/townDraft.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Town } from '../../domain/ambient/Town.ts';
import { buildRetryPrompt } from './dossierPrompt.ts';
import type { AiErrorCode } from './GameMasterAI.ts';
import { readJson } from './readJson.ts';
import { readTownAnswer } from './readTownAnswer.ts';
import type { BudgetScope, TextModel } from './TextModel.ts';
import { buildTownPrompt, type TownPromptInput } from './townPrompt.ts';

export type TownOutcome =
  | { ok: true; town: Town }
  | { ok: false; error: 'invalid_draft' | AiErrorCode; scope?: BudgetScope };

/**
 * Asks the model for the people of a place and what they say. An answer with nobody who speaks is asked for again
 * once, with what was wrong with it; an error of the model is not asked again.
 */
export async function draftTown(
  { model, newId }: { model: TextModel; newId: () => string },
  input: TownPromptInput,
): Promise<TownOutcome> {
  const known = { ...input, portraits: new Set(input.portraits.map(({ id }) => id)), newId };
  const prompt = buildTownPrompt(input);
  const first = await model.complete(prompt);
  if (!first.ok) return first;
  const read = readTownAnswer(readJson(first.text), known);
  if (read.ok) return read;
  const second = await model.complete(buildRetryPrompt(prompt, first.text, read.issues));
  if (!second.ok) return second;
  const again = readTownAnswer(readJson(second.text), known);
  return again.ok ? again : { ok: false, error: 'invalid_draft' };
}

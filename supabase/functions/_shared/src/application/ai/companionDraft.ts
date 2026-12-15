// Generated from src/application/ai/companionDraft.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { GeneratedCompanion } from '../campaign/companion/CompanionWriter.ts';
import { buildCompanion, readChoices } from '../character/companion/buildCompanion.ts';
import { buildCompanionPrompt, type CompanionPromptInput } from './companionPrompt.ts';
import { buildRetryPrompt, type DraftIssue } from './dossierPrompt.ts';
import type { AiErrorCode } from './GameMasterAI.ts';
import type { BudgetScope, TextModel, TextRequest } from './TextModel.ts';

export type CompanionOutcome =
  | { ok: true; companion: GeneratedCompanion }
  | { ok: false; error: 'invalid_draft' | AiErrorCode; scope?: BudgetScope };

type Attempt =
  | { ok: true; companion: GeneratedCompanion }
  | { ok: false; error: AiErrorCode; scope?: BudgetScope }
  | { ok: false; error: 'invalid_draft'; text: string; issues: readonly DraftIssue[] };

const parse = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    // Not JSON as it is: the caller tries the object inside it.
  }
  return undefined;
};

/** The JSON of the text, or else the object between its first `{` and its last `}`, whatever surrounds it. */
const readJson = (text: string): unknown =>
  parse(text) ?? parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));

/**
 * Asks the model for a companion and builds it. The model only chooses: its choices must be options
 * of the profile and then go through the character wizard's reducer, validation and `build`, so what
 * comes out is a character the sheet accepts. A draft that fails is asked for again once, with what
 * was wrong with it; if the second one fails too the answer is `invalid_draft`. An error of the
 * model is not asked again. The id of the character is made here, as the model cannot make UUIDs.
 */
export async function draftCompanion(
  deps: { model: TextModel; newId: () => string },
  input: CompanionPromptInput,
): Promise<CompanionOutcome> {
  const attempt = async (prompt: TextRequest): Promise<Attempt> => {
    const answer = await deps.model.complete(prompt);
    if (!answer.ok) return answer;
    const read = readChoices(readJson(answer.text), input.profile);
    const built = read.ok
      ? buildCompanion(read.choices, input.profile, input.level, deps.newId)
      : read;
    return built.ok
      ? built
      : { ok: false, error: 'invalid_draft', text: answer.text, issues: built.issues };
  };
  const prompt = buildCompanionPrompt(input);
  const first = await attempt(prompt);
  if (first.ok || first.error !== 'invalid_draft') return first;
  const second = await attempt(buildRetryPrompt(prompt, first.text, first.issues));
  // Stryker disable next-line ConditionalExpression: without it a built companion has no `error`, so it is returned by the line below all the same
  if (second.ok) return second;
  return second.error === 'invalid_draft' ? { ok: false, error: 'invalid_draft' } : second;
}

// Generated from src/application/ai/mapDraft.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { parseRoomPlan } from '../../domain/board/plan/parseRoomPlan.ts';
import { buildMapFromPlan } from '../board/generated/buildMap.ts';
import type { GeneratedMap } from '../campaign/dossier/CampaignWriter.ts';
import { buildRetryPrompt, type DraftIssue } from './dossierPrompt.ts';
import type { AiErrorCode } from './GameMasterAI.ts';
import { buildMapPrompt, type MapPromptInput } from './mapPrompt.ts';
import { readJson } from './readJson.ts';
import type { BudgetScope, TextModel, TextRequest } from './TextModel.ts';

export type MapOutcome =
  | { ok: true; map: GeneratedMap }
  | { ok: false; error: 'invalid_draft' | AiErrorCode; scope?: BudgetScope };

type Attempt =
  | { ok: true; map: GeneratedMap }
  | { ok: false; error: AiErrorCode; scope?: BudgetScope }
  | { ok: false; error: 'invalid_draft'; text: string; issues: readonly DraftIssue[] };

/**
 * Asks the model for the rooms of a place and draws the map. The model only describes: its plan
 * must pass `parseRoomPlan`, and the cells come from `buildMapFromPlan`, never from the model, so
 * what comes out is a map that the rules of every map accept. A plan that fails is asked for again
 * once, with what was wrong with it; if the second one fails too the answer is `invalid_draft`.
 * An error of the model is not asked again. The ids of the zones and the lights are made here. Traps, secrets and
 * secret doors are only in a map that was asked for them (`secrets`): the model is not told of them otherwise, and
 * what it writes of them anyway is left out.
 */
export async function draftMap(
  deps: { model: TextModel; newId: () => string },
  input: MapPromptInput,
): Promise<MapOutcome> {
  const attempt = async (prompt: TextRequest): Promise<Attempt> => {
    const answer = await deps.model.complete(prompt);
    if (!answer.ok) return answer;
    const plan = parseRoomPlan(readJson(answer.text), { secrets: input.secrets === true });
    return plan.ok
      ? { ok: true, map: { name: plan.plan.name, map: buildMapFromPlan(plan.plan, deps.newId) } }
      : { ok: false, error: 'invalid_draft', text: answer.text, issues: plan.issues };
  };
  const prompt = buildMapPrompt(input);
  const first = await attempt(prompt);
  if (first.ok || first.error !== 'invalid_draft') return first;
  const second = await attempt(buildRetryPrompt(prompt, first.text, first.issues));
  return !second.ok && second.error === 'invalid_draft'
    ? { ok: false, error: 'invalid_draft' }
    : second;
}

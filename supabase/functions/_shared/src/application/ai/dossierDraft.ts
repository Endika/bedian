// Generated from src/application/ai/dossierDraft.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Dossier } from '../../domain/campaign/dossier/Dossier.ts';
import {
  DOSSIER_SECTIONS,
  isDossierId,
  parseDossier,
} from '../../domain/campaign/dossier/parseDossier.ts';
import {
  buildDossierPrompt,
  buildRetryPrompt,
  type DossierPromptInput,
  type DraftIssue,
  offeredCreatures,
} from './dossierPrompt.ts';
import type { AiErrorCode } from './GameMasterAI.ts';
import type { BudgetScope, TextModel, TextRequest } from './TextModel.ts';

export type DraftFailure = 'invalid_draft' | AiErrorCode;

export type DraftOutcome =
  | { ok: true; dossier: Dossier }
  | { ok: false; error: DraftFailure; scope?: BudgetScope };

type Attempt =
  | { ok: true; dossier: Dossier }
  | { ok: false; error: AiErrorCode; scope?: BudgetScope }
  | {
      ok: false;
      error: 'invalid_draft';
      scope?: undefined;
      text: string;
      issues: readonly DraftIssue[];
    };

const FOE = /^[1-9]\d? × (\S.*)$/;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const parse = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    // Not JSON: there is nothing to return.
  }
  return undefined;
};

/** The JSON of the text, or else the object between its first `{` and its last `}`, whatever surrounds it (a code fence, a sentence); undefined if there is none. */
const readJson = (text: string): unknown =>
  parse(text) ?? parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));

/** Gives a new id to every item whose id is not a UUID or repeats one before it, as the model cannot make UUIDs. */
function withIds(draft: unknown, newId: () => string): unknown {
  if (!isRecord(draft)) return draft;
  const seen = new Set<string>();
  const items = Object.fromEntries(
    Object.keys(DOSSIER_SECTIONS)
      .filter((name) => Array.isArray(draft[name]))
      .map((name) => [
        name,
        (draft[name] as unknown[]).map((item) => {
          if (!isRecord(item)) return item;
          const id = isDossierId(item.id) && !seen.has(item.id) ? item.id : newId();
          seen.add(id);
          return { ...item, id };
        }),
      ]),
  );
  return { ...draft, ...items };
}

/** Every foe that is not "N × Name" with the name of a creature it was offered. */
function foeIssues(dossier: Dossier, known: ReadonlySet<string>): DraftIssue[] {
  return dossier.encounters.flatMap((encounter, index) =>
    encounter.foes === ''
      ? []
      : encounter.foes
          .split('; ')
          .filter((part) => {
            const name = FOE.exec(part)?.[1];
            // Stryker disable next-line ConditionalExpression: equivalent, a part that does not match is never a name that was offered
            return name === undefined || !known.has(name);
          })
          .map((part) => ({
            path: `encounters[${index}].foes`,
            reason: 'not_a_listed_creature',
            detail: part,
          })),
  );
}

/** The failure of an attempt without what only the retry needs: the text and the issues. */
const failure = ({ error, scope }: Extract<Attempt, { ok: false }>): DraftOutcome =>
  scope === undefined ? { ok: false, error } : { ok: false, error, scope };

function check(text: string, known: ReadonlySet<string>, newId: () => string): Attempt {
  const parsed = parseDossier(withIds(readJson(text), newId));
  const issues = parsed.ok
    ? foeIssues(parsed.dossier, known)
    : [{ path: parsed.issue.path, reason: parsed.issue.reason }];
  return parsed.ok && issues.length === 0
    ? { ok: true, dossier: parsed.dossier }
    : { ok: false, error: 'invalid_draft', text, issues };
}

/**
 * Asks the model for a dossier and checks it: it must fit the dossier's limits and name only the
 * creatures it was offered, those of the compendium up to the challenge the party can face. A draft
 * that does not is asked for again once, with what was wrong with it; if the second one fails too
 * the answer is `invalid_draft`. An error of the model is not asked again. The ids are made here, as
 * UUIDs, whenever the model's are not.
 */
export async function draftDossier(
  deps: { model: TextModel; newId: () => string },
  input: DossierPromptInput,
): Promise<DraftOutcome> {
  const known = new Set(
    offeredCreatures(input.creatures, input.players.levels).map((creature) => creature.name),
  );
  const attempt = async (prompt: TextRequest): Promise<Attempt> => {
    const answer = await deps.model.complete(prompt);
    return answer.ok ? check(answer.text, known, deps.newId) : answer;
  };
  const prompt = buildDossierPrompt(input);
  const first = await attempt(prompt);
  if (first.ok || first.error !== 'invalid_draft') return first;
  const second = await attempt(buildRetryPrompt(prompt, first.text, first.issues));
  return second.ok ? second : failure(second);
}

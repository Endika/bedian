// Generated from src/application/ai/dossierDraft.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Dossier } from '../../domain/campaign/dossier/Dossier.ts';
import { FOE_SEPARATOR, parseFoePart } from '../../domain/campaign/dossier/foeText.ts';
import {
  DOSSIER_SECTIONS,
  isDossierId,
  parseDossier,
} from '../../domain/campaign/dossier/parseDossier.ts';
import { isObject } from '../../domain/shared/schema.ts';
import {
  buildDossierPrompt,
  buildRetryPrompt,
  type DossierPromptInput,
  type DraftIssue,
  offeredCreatures,
} from './dossierPrompt.ts';
import type { AiErrorCode } from './GameMasterAI.ts';
import { readJson } from './readJson.ts';
import type { BudgetScope, TextModel, TextRequest } from './TextModel.ts';

export type DraftFailure = 'invalid_draft' | AiErrorCode;

export type DraftOutcome =
  { ok: true; dossier: Dossier } | { ok: false; error: DraftFailure; scope?: BudgetScope };

export type Attempt =
  | { ok: true; dossier: Dossier }
  | { ok: false; error: AiErrorCode; scope?: BudgetScope }
  | {
      ok: false;
      error: 'invalid_draft';
      scope?: undefined;
      text: string;
      issues: readonly DraftIssue[];
    };

const eachItem = (
  list: unknown,
  change: (item: Record<string, unknown>) => Record<string, unknown>,
): unknown =>
  Array.isArray(list) ? list.map((item) => (isObject(item) ? change(item) : item)) : list;

/**
 * Models cannot make UUIDs: bad or repeated ids are replaced and references follow; an unknown name
 * is left out. `known` maps `section:shortName`, such as `places:p1`, to the item.
 */
export function withIds(
  draft: unknown,
  newId: () => string,
  known: ReadonlyMap<string, string> = new Map(),
): unknown {
  if (!isObject(draft)) return draft;
  const seen = new Set<string>();
  const renamed = new Map(known);
  const sections = Object.fromEntries(
    Object.keys(DOSSIER_SECTIONS).map((section) => [
      section,
      eachItem(draft[section], (item) => {
        const own = known.get(`${section}:${item.id}`) ?? item.id;
        const id = isDossierId(own) && !seen.has(own) ? own : newId();
        seen.add(id);
        if (typeof item.id === 'string') renamed.set(`${section}:${item.id}`, id);
        return { ...item, id };
      }),
    ]),
  );
  const idOf = (section: string, name: unknown) => renamed.get(`${section}:${name}`);
  const idsOf = (section: string, names: unknown) =>
    Array.isArray(names) ? [...new Set(names.flatMap((name) => idOf(section, name) ?? []))] : [];
  return {
    ...draft,
    ...sections,
    scenes: eachItem(sections.scenes, (item) => ({
      ...item,
      placeIds: idsOf('places', item.placeIds),
      npcIds: idsOf('npcs', item.npcIds),
      treasureIds: idsOf('treasures', item.treasureIds),
    })),
    encounters: eachItem(sections.encounters, (item) => ({
      ...item,
      placeId: idOf('places', item.placeId) ?? null,
    })),
  };
}

export function foeIssues(dossier: Dossier, known: ReadonlySet<string>): DraftIssue[] {
  return dossier.encounters.flatMap((encounter, index) =>
    encounter.foes === ''
      ? []
      : encounter.foes
          .split(FOE_SEPARATOR)
          .filter((part) => {
            const name = parseFoePart(part)?.name;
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
 * Only creatures offered (compendium, up to the party's challenge). A bad draft is retried once; a
 * model error is not.
 */
export async function draftDossier(
  deps: { model: TextModel; newId: () => string },
  input: DossierPromptInput,
): Promise<DraftOutcome> {
  const known = new Set(
    offeredCreatures(input.creatures, input.players.levels).map((creature) => creature.name),
  );
  return askTwice(deps.model, buildDossierPrompt(input), (text) => check(text, known, deps.newId));
}

export async function askTwice(
  model: TextModel,
  prompt: TextRequest,
  check: (text: string) => Attempt,
): Promise<DraftOutcome> {
  const attempt = async (request: TextRequest): Promise<Attempt> => {
    const answer = await model.complete(request);
    return answer.ok ? check(answer.text) : answer;
  };
  const first = await attempt(prompt);
  if (first.ok || first.error !== 'invalid_draft') return first;
  const second = await attempt(buildRetryPrompt(prompt, first.text, first.issues));
  return second.ok ? second : failure(second);
}

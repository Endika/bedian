// Generated from src/application/ai/dossierCompletion.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Dossier } from '../../domain/campaign/dossier/Dossier.ts';
import { DOSSIER_SECTION_NAMES } from '../../domain/campaign/dossier/dossierGaps.ts';
import { fillDossier } from '../../domain/campaign/dossier/fillDossier.ts';
import {
  DOSSIER_SECTIONS,
  parseDossier,
  parseUnfinishedDossier,
} from '../../domain/campaign/dossier/parseDossier.ts';
import { isObject } from '../../domain/shared/schema.ts';
import {
  buildCompletionPrompt,
  type CompletionPromptInput,
  shortNames,
} from './dossierCompletionPrompt.ts';
import { type Attempt, askTwice, type DraftOutcome, foeIssues, withIds } from './dossierDraft.ts';
import { type DraftIssue, offeredCreatures } from './dossierPrompt.ts';
import { readJson } from './readJson.ts';
import type { TextModel } from './TextModel.ts';

/**
 * The answer laid over the dossier, to be read as one: what it leaves out is what there was, and
 * the texts a new item leaves out are blank. It never says a map or a list of creatures.
 */
function overlay(current: Dossier, answer: unknown): unknown {
  if (!isObject(answer)) return answer;
  const sections = DOSSIER_SECTION_NAMES.flatMap((section) => {
    const mine: readonly { id: string }[] = current[section];
    const theirs = answer[section] ?? [];
    if (!Array.isArray(theirs)) return [];
    const blank = Object.fromEntries(
      Object.keys(DOSSIER_SECTIONS[section].fields).map((field) => [field, '']),
    );
    const said = (item: unknown) => (isObject(item) ? item : {});
    const items = [
      ...mine.map((item) => ({
        ...item,
        ...theirs.map(said).find((candidate) => candidate.id === item.id),
      })),
      ...theirs.filter((item) => !mine.some(({ id }) => id === said(item).id)),
    ].map((item) => (isObject(item) ? { ...blank, ...item, mapId: null, foeList: [] } : item));
    return [[section, items] as const];
  });
  return { ...current, ...answer, ...Object.fromEntries(sections) };
}

/** Only the creatures the model proposed are its to answer for. */
const proposedFoes = (current: Dossier, dossier: Dossier): Dossier => ({
  ...dossier,
  encounters: dossier.encounters.map((encounter) =>
    current.encounters.some(({ id, foes }) => id === encounter.id && foes === encounter.foes)
      ? { ...encounter, foes: '' }
      : encounter,
  ),
});

/**
 * Asks the model for what a dossier lacks and gives it completed. What was written or linked is the
 * same in the answer, whatever the model says (`fillDossier`), and the result fits every limit. As
 * with a draft, an answer that does not is asked for once more.
 */
export async function completeDossier(
  deps: { model: TextModel; newId: () => string },
  input: CompletionPromptInput,
): Promise<DraftOutcome> {
  const current = input.dossier;
  const creatures = new Set(
    offeredCreatures(input.creatures, input.players.levels).map((creature) => creature.name),
  );
  const names = shortNames(current);
  const known = new Map(
    DOSSIER_SECTION_NAMES.flatMap((section) =>
      current[section].map((item) => [`${section}:${names.get(item.id)}`, item.id] as const),
    ),
  );
  const check = (text: string): Attempt => {
    const refuse = (issues: readonly DraftIssue[]): Attempt => ({
      ok: false,
      error: 'invalid_draft',
      text,
      issues,
    });
    const proposal = parseUnfinishedDossier(
      overlay(current, withIds(readJson(text), deps.newId, known)),
    );
    if (!proposal.ok) return refuse([proposal.issue]);
    const filled = parseDossier(fillDossier(current, proposal.dossier).dossier);
    if (!filled.ok) return refuse([filled.issue]);
    const issues = foeIssues(proposedFoes(current, filled.dossier), creatures);
    return issues.length === 0 ? { ok: true, dossier: filled.dossier } : refuse(issues);
  };
  return askTwice(deps.model, buildCompletionPrompt(input), check);
}

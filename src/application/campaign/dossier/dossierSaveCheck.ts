import type { Dossier } from '../../../domain/campaign/dossier/Dossier';
import { DOSSIER_SECTIONS } from '../../../domain/campaign/dossier/parseDossier';
import { describeIssue } from './dossierIssueMessages';
import {
  type DossierNotice,
  type DossierPending,
  type DossierProblem,
  type DossierWarning,
  WARNINGS,
} from './dossierStatus';
import { pendingKey } from './dossierSummaryMessages';

const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many);

const isRequired = (entry: DossierPending): entry is DossierProblem => entry.kind === 'required';

const isWarning = (entry: DossierPending): entry is DossierNotice => entry.kind === 'warning';

/** The key of a field a person has been in: the item it is in (none for the general data) and its name. */
export const touchKey = (itemId: string | null, field: string): string => `${itemId}|${field}`;

/** What is wrong with a field a person has already been in, in the words of the save; the same rules as saving. */
export function liveFieldError(
  pending: readonly DossierPending[],
  touched: ReadonlySet<string>,
  at: { itemId: string | null; field: string },
  path: string,
): string | null {
  if (!touched.has(touchKey(at.itemId, at.field))) return null;
  const found = pending
    .filter(isRequired)
    .find((entry) => entry.target.itemId === at.itemId && entry.target.field === at.field);
  return found ? describeIssue({ path, reason: found.reason }) : null;
}

/** The fields that block saving, as touched: what a failed save shows all at once. */
export const requiredKeys = (pending: readonly DossierPending[]): string[] =>
  pending.filter(isRequired).map((entry) => touchKey(entry.target.itemId, entry.target.field!));

/** «Faltan 2 datos obligatorios» and «3 avisos» for the bar: each is null when there are none. */
export function barCounts(pending: readonly DossierPending[]): {
  required: string | null;
  warned: string | null;
} {
  const warned = pending.filter(isWarning).length;
  const required = pending.length - warned;
  return {
    required:
      required === 0
        ? null
        : plural(required, 'Falta 1 dato obligatorio', `Faltan ${required} datos obligatorios`),
    warned: warned === 0 ? null : plural(warned, '1 aviso', `${warned} avisos`),
  };
}

/** Where «go to the first» goes: what blocks saving before what only warns. */
export const firstRequired = (pending: readonly DossierPending[]): DossierProblem | undefined =>
  pending.find(isRequired);

export const firstToFix = (pending: readonly DossierPending[]): DossierPending | undefined =>
  firstRequired(pending) ?? pending[0];

export const firstWarning = (pending: readonly DossierPending[]): DossierNotice | undefined =>
  pending.find(isWarning);

/** The same warnings, for the same things, are the same set: what tells whether the owner has already been told. */
export const warningsKey = (pending: readonly DossierPending[]): string =>
  pending.filter(isWarning).map(pendingKey).join(';');

const SENTENCES: Readonly<Record<DossierWarning, (n: number, name: string) => string>> = {
  scene_without_place: (n, name) => `La escena ${n}, "${name}", no tiene lugar`,
  encounter_without_place: (n, name) => `El encuentro ${n}, "${name}", no tiene lugar`,
  place_without_map: (_n, name) => `El lugar "${name}" no tiene mapa`,
  place_unused: (_n, name) => `El lugar "${name}" no se usa en ninguna escena ni encuentro`,
};

/** How many warnings are listed before the rest are only counted. */
export const LISTED_WARNINGS = 6;

/** The warnings in plain words, grouped by what is missing and capped: the rest is counted in `more`. */
export function warningLines(
  draft: Dossier,
  pending: readonly DossierPending[],
): { lines: string[]; more: string | null } {
  const sentences = pending
    .filter(isWarning)
    .sort((a, b) => WARNINGS.indexOf(a.reason) - WARNINGS.indexOf(b.reason))
    .map(({ reason, target }) => {
      const section = target.section!;
      const items = draft[section] as readonly ({ id: string } & Record<string, string>)[];
      const index = items.findIndex((item) => item.id === target.itemId);
      const [first] = Object.keys(DOSSIER_SECTIONS[section].fields);
      return SENTENCES[reason](index + 1, items[index]![first!]!.trim());
    });
  const rest = sentences.length - LISTED_WARNINGS;
  return {
    lines: sentences.slice(0, LISTED_WARNINGS),
    more: rest > 0 ? `y ${rest} más` : null,
  };
}

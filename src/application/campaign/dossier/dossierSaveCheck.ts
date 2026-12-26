import type { Dossier } from '../../../domain/campaign/dossier/Dossier';
import { DOSSIER_SECTIONS } from '../../../domain/campaign/dossier/parseDossier';
import { plural } from '../../shared/plural';
import { describeIssue } from './dossierIssueMessages';
import {
  type DossierNotice,
  type DossierPending,
  type DossierProblem,
  type DossierWarning,
  WARNINGS,
} from './dossierStatus';
import { pendingKey } from './dossierSummaryMessages';

const isRequired = (entry: DossierPending): entry is DossierProblem => entry.kind === 'required';

const isWarning = (entry: DossierPending): entry is DossierNotice => entry.kind === 'warning';

/** `itemId` null is the general data. */
export const touchKey = (itemId: string | null, field: string): string => `${itemId}|${field}`;

/** Only for touched fields; same rules as saving. */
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

export const requiredKeys = (pending: readonly DossierPending[]): string[] =>
  pending.filter(isRequired).map((entry) => touchKey(entry.target.itemId, entry.target.field!));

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

export const firstRequired = (pending: readonly DossierPending[]): DossierProblem | undefined =>
  pending.find(isRequired);

export const firstToFix = (pending: readonly DossierPending[]): DossierPending | undefined =>
  firstRequired(pending) ?? pending[0];

export const firstWarning = (pending: readonly DossierPending[]): DossierNotice | undefined =>
  pending.find(isWarning);

/** Tells whether the owner was already told of these warnings. */
export const warningsKey = (pending: readonly DossierPending[]): string =>
  pending.filter(isWarning).map(pendingKey).join(';');

const SENTENCES: Readonly<Record<DossierWarning, (n: number, name: string) => string>> = {
  scene_without_place: (n, name) => `La escena ${n}, "${name}", no tiene lugar`,
  encounter_without_place: (n, name) => `El encuentro ${n}, "${name}", no tiene lugar`,
  place_without_map: (_n, name) => `El lugar "${name}" no tiene mapa`,
  place_unused: (_n, name) => `El lugar "${name}" no se usa en ninguna escena ni encuentro`,
};

export const LISTED_WARNINGS = 6;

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

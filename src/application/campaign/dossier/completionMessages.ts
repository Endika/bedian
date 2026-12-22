import type { DossierIssue } from '../../../domain/campaign/dossier/parseDossier';
import { describeIssue } from './dossierIssueMessages';
import type { MergedCompletion } from './mergeCompletion';

const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** What the AI did to the dossier, once it is in the form. */
export function completionMessage({ filled, added, left }: Omit<MergedCompletion, 'dossier'>) {
  const done = [
    ...(filled > 0 ? [`ha rellenado ${count(filled, 'hueco', 'huecos')}`] : []),
    ...(added > 0 ? [`ha añadido ${count(added, 'elemento', 'elementos')}`] : []),
  ];
  const full =
    left > 0
      ? ` No ${left === 1 ? 'cabía' : 'cabían'} ${count(left, 'elemento', 'elementos')} más.`
      : '';
  return done.length === 0
    ? `La IA no ha encontrado nada que añadir.${full}`
    : `La IA ${done.join(' y ')}: revísalo y guarda cuando quieras.${full}`;
}

/** Why a dossier cannot be sent to be completed. */
export const cannotCompleteMessage = (issue: DossierIssue): string =>
  `Corrige esto antes de pedírselo a la IA: ${describeIssue(issue)}`;

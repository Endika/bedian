import type { DossierIssue } from '../../../domain/campaign/dossier/parseDossier';
import { andList } from '../../shared/lists';
import { counted } from '../../shared/plural';
import { describeIssue } from './dossierIssueMessages';
import type { MergedCompletion } from './mergeCompletion';

export function completionMessage({ filled, added, left }: Omit<MergedCompletion, 'dossier'>) {
  const done = [
    ...(filled > 0 ? [`ha rellenado ${counted(filled, 'hueco', 'huecos')}`] : []),
    ...(added > 0 ? [`ha añadido ${counted(added, 'elemento', 'elementos')}`] : []),
  ];
  const full =
    left > 0
      ? ` No ${left === 1 ? 'cabía' : 'cabían'} ${counted(left, 'elemento', 'elementos')} más.`
      : '';
  return done.length === 0
    ? `La IA no ha encontrado nada que añadir.${full}`
    : `La IA ${andList(done)}: revísalo y guarda cuando quieras.${full}`;
}

export const cannotCompleteMessage = (issue: DossierIssue): string =>
  `Corrige esto antes de pedírselo a la IA: ${describeIssue(issue)}`;

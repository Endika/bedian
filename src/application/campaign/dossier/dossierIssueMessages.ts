import { MAX_LABEL_LENGTH } from '../../../domain/board/GridMap';
import {
  DOSSIER_SECTIONS,
  DOSSIER_TEXT_BOUNDS,
  type DossierIssue,
  type DossierIssueReason,
  MAX_DOSSIER_BYTES,
  MAX_LINKED,
} from '../../../domain/campaign/dossier/parseDossier';

const CROOKED = () => 'Este dato ha llegado torcido: recarga el dosier e inténtalo de nuevo.';

const LINKED_LISTS: ReadonlySet<string | undefined> = new Set([
  'placeIds',
  'npcIds',
  'treasureIds',
  'foeList',
]);

const FOE_NAME = /\.foeList\[\d+\]\.name$/;
const PATH = /^(\w+)(?:\[\d+\])?(?:\.(\w+))?$/;

/** The limit of what the path points at: a general field, a section or a field of an item. */
function maxAt(path: string): number {
  if (FOE_NAME.test(path)) return MAX_LABEL_LENGTH;
  const match = PATH.exec(path)!;
  const head = match[1]!;
  const field = match[2];
  if (LINKED_LISTS.has(field)) return MAX_LINKED;
  if (head in DOSSIER_TEXT_BOUNDS)
    return DOSSIER_TEXT_BOUNDS[head as keyof typeof DOSSIER_TEXT_BOUNDS].max;
  const section = DOSSIER_SECTIONS[head as keyof typeof DOSSIER_SECTIONS];
  const fields: Readonly<Record<string, { max: number }>> = section.fields;
  return field ? (fields[field] as { max: number }).max : section.max;
}

const MESSAGES: Record<DossierIssueReason, (path: string) => string> = {
  not_an_object: CROOKED,
  not_text: CROOKED,
  bad_id: CROOKED,
  repeated_id: CROOKED,
  not_a_list: CROOKED,
  bad_count: () => 'La cantidad de cada enemigo va de 1 a 20.',
  new_line: () => 'Este campo es de una sola línea: quita los saltos de línea.',
  too_short: () => 'Este campo no puede quedarse en blanco: escribe algo.',
  too_long: (path) => `Este texto no cabe: como mucho ${maxAt(path)} caracteres.`,
  too_many: (path) => `Hay demasiados elementos en este apartado: como mucho ${maxAt(path)}.`,
  too_big: () =>
    `El dosier entero pesa demasiado: no puede pasar de ${MAX_DOSSIER_BYTES / 1024} KB. Acorta textos o quita elementos.`,
};

/** What is wrong with the field `parseDossier` points at, to be shown next to it. */
export function describeIssue(issue: DossierIssue): string {
  return MESSAGES[issue.reason](issue.path);
}

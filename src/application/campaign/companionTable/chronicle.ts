import type { GmTurnAnswer } from '../../ai/GmGateway';

/** The most entries the log keeps; the oldest go first. */
export const CHRONICLE_LIMIT = 40;

export type ChronicleEntry = {
  /** Who is telling it: the name of a companion. */
  author: string;
  kind: 'narration' | 'speech';
  text: string;
};

/** What is said of a turn whose narration was refused as invalid in every step: nothing was told, and perhaps something was done. */
const refusedText = (author: string, answer: GmTurnAnswer): string =>
  answer.tools.length > 0
    ? `${author} ha actuado, pero sus palabras no eran válidas.`
    : `La respuesta de ${author} no era válida.`;

/** What a turn told, as the log shows it; a turn that told nothing says so, and says whether its answer was refused as invalid. */
export function chronicleOf(author: string, answer: GmTurnAnswer): ChronicleEntry[] {
  const told = answer.blocks.map(({ kind, text }): ChronicleEntry => ({ author, kind, text }));
  if (told.length > 0) return told;
  const text = answer.refused
    ? refusedText(author, answer)
    : `${author} no dice nada en este turno.`;
  return [{ author, kind: 'narration', text }];
}

/** What the table says when a companion ends its turn, so that it is noticed with the log out of sight. */
export const turnNotice = (author: string, answer: GmTurnAnswer): string =>
  answer.refused && answer.blocks.length === 0
    ? refusedText(author, answer)
    : `${author} ha terminado su turno.`;

/** The log with new entries at the end, trimmed to `CHRONICLE_LIMIT`. */
export const appendChronicle = (
  log: readonly ChronicleEntry[],
  entries: readonly ChronicleEntry[],
): ChronicleEntry[] => [...log, ...entries].slice(-CHRONICLE_LIMIT);

export const EMPTY_CHRONICLE =
  'Aquí se irá contando lo que hagan y digan los compañeros cuando les llegue el turno.';

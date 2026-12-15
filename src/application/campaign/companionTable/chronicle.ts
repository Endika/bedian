import type { GmTurnAnswer } from '../../ai/GmGateway';

/** The most entries the log keeps; the oldest go first. */
export const CHRONICLE_LIMIT = 40;

export type ChronicleEntry = {
  /** Who is telling it: the name of a companion. */
  author: string;
  kind: 'narration' | 'speech';
  text: string;
};

/** What a turn told, as the log shows it; a turn that told nothing says so. */
export function chronicleOf(author: string, answer: GmTurnAnswer): ChronicleEntry[] {
  const told = answer.blocks.map(({ kind, text }): ChronicleEntry => ({ author, kind, text }));
  return told.length > 0
    ? told
    : [{ author, kind: 'narration', text: `${author} no dice nada en este turno.` }];
}

/** The log with new entries at the end, trimmed to `CHRONICLE_LIMIT`. */
export const appendChronicle = (
  log: readonly ChronicleEntry[],
  entries: readonly ChronicleEntry[],
): ChronicleEntry[] => [...log, ...entries].slice(-CHRONICLE_LIMIT);

export const EMPTY_CHRONICLE =
  'Aquí se irá contando lo que hagan y digan los compañeros cuando les llegue el turno.';

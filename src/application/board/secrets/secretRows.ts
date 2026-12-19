import type { BoardToken } from '../../../domain/board/BoardToken';
import type { SecretsAnswer } from '../BoardGateway';
import { ZONE_KIND_LABELS } from '../editor/entities';

export const NO_DIFFICULTY = 'Sin dificultad: nadie lo comprobará';
const UNKNOWN_TOKEN = 'Una ficha';

/** What a token made of a zone, as the game master reads it: «Ana 12 contra 15». */
export type MarkLine = { tokenId: string; text: string; found: boolean };

/** One zone of the panel of secrets. */
export type SecretRow = {
  id: string;
  kind: string;
  title: string;
  /** The difficulty, for the game master's own view; none for the view of someone else. */
  difficulty: string | null;
  marks: readonly MarkLine[];
  /** The cells it covers, to show where it is. */
  cells: readonly number[];
};

/**
 * The panel of secrets from an answer: each zone that hides something with its difficulty and what each token
 * made of it, for the game master's own view; for any other, the zones that view found, with their kind
 * and nothing else.
 */
export function secretRows(answer: SecretsAnswer, tokens: readonly BoardToken[]): SecretRow[] {
  if (answer.view === 'found') {
    return answer.zones.map(({ id, kind, cells }) => ({
      id,
      kind: ZONE_KIND_LABELS[kind],
      title: ZONE_KIND_LABELS[kind],
      difficulty: null,
      marks: [],
      cells,
    }));
  }
  const labelOf = (tokenId: string) =>
    tokens.find(({ id }) => id === tokenId)?.label ?? UNKNOWN_TOKEN;
  return answer.zones.map(({ id, kind, name, dc, cells, marks }) => ({
    id,
    kind: ZONE_KIND_LABELS[kind],
    title: name === '' ? ZONE_KIND_LABELS[kind] : name,
    difficulty: dc === null ? NO_DIFFICULTY : `CD ${dc}`,
    marks: marks.map((mark) => ({
      tokenId: mark.tokenId,
      text: `${labelOf(mark.tokenId)} ${mark.score} contra ${mark.dc}`,
      found: mark.found,
    })),
    cells,
  }));
}

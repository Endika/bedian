import type { BoardToken } from '../../../domain/board/BoardToken';
import { type DistanceUnit, distanceText } from '../../../domain/campaign/distanceUnit';
import type { FoundClue, SecretsAnswer } from '../BoardGateway';
import { ZONE_KIND_LABELS } from '../editor/entities';
import { CLUE_SENSE_LABELS } from './clueWords';

export const NO_DIFFICULTY = 'Sin dificultad: nadie lo comprobará';
const UNKNOWN_TOKEN = 'Una ficha';

/** What a token made of a zone, as the game master reads it: «Ana 12 contra 15». */
export type MarkLine = { tokenId: string; text: string; found: boolean };

/** The clue of a zone as the panel says it: the sense, the words, and how far it reaches for the game master, who is the only one told. */
export type ClueRow = { sense: string; text: string; reach: string | null };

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
  clue: ClueRow | null;
};

const clueRow = ({ sense, text }: FoundClue, reach: string | null): ClueRow => ({
  sense: CLUE_SENSE_LABELS[sense],
  text,
  reach,
});

/**
 * The panel of secrets from an answer: each zone that hides something with its difficulty and what each token
 * made of it, for the game master's own view; for any other, the zones that view found, with their kind
 * and nothing else.
 */
export function secretRows(
  answer: SecretsAnswer,
  tokens: readonly BoardToken[],
  unit: DistanceUnit,
): SecretRow[] {
  if (answer.view === 'found') {
    return answer.zones.map(({ id, kind, cells, clue }) => ({
      id,
      kind: ZONE_KIND_LABELS[kind],
      title: ZONE_KIND_LABELS[kind],
      difficulty: null,
      marks: [],
      cells,
      clue: clue ? clueRow(clue, null) : null,
    }));
  }
  const labelOf = (tokenId: string) =>
    tokens.find(({ id }) => id === tokenId)?.label ?? UNKNOWN_TOKEN;
  return answer.zones.map(({ id, kind, name, dc, cells, marks, clue }) => ({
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
    clue: clue ? clueRow(clue, distanceText(clue.feet, unit)) : null,
  }));
}

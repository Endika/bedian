import type { BoardToken } from '../../../domain/board/BoardToken';
import { type DistanceUnit, distanceText } from '../../../domain/campaign/distanceUnit';
import type { FoundClue, SecretsAnswer, TrapStatus, ZoneMark } from '../BoardGateway';
import { ZONE_KIND_LABELS } from '../editor/entities';
import { CLUE_SENSE_LABELS } from './clueWords';
import { STIRS } from './foundNotice';

/** What a creature that hides is called in the panel of secrets, for the game master. */
const HIDING_KIND = 'Criatura oculta';

export const NO_DIFFICULTY = 'Sin dificultad: nadie lo comprobará';
export const UNKNOWN_TOKEN = 'Una ficha';

/** What a token made of a zone, as the game master reads it: «Ana 12 contra 15». */
export type MarkLine = { tokenId: string; text: string; found: boolean };

/** The clue of a zone as the panel says it: the sense, the words, and how far it reaches for the game master, who is the only one told. */
export type ClueRow = { sense: string; text: string; reach: string | null };

/** What became of a trap, as the game master reads it, and what can be done to it. */
export type TrapRow = {
  state: string;
  armed: boolean;
  /** Whether what it did to the one who walked in is still to be written. */
  pending: boolean;
};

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
  trap: TrapRow | null;
  /** Who stepped on a zone that warns: «Pisada por Ana»; null for any other zone, and for one nobody has stepped on. */
  stepped: string | null;
  /** Whether the game master can mark it as found by the party: it has a difficulty to be found by. */
  canFind: boolean;
  /** The token to show to the players, for a creature that hides and was noticed; null for anything else. */
  reveal: string | null;
};

const times = (count: number) => (count === 1 ? 'una vez' : `${count} veces`);

const trapRow = ({ armed, timesSprung, pending }: TrapStatus): TrapRow => {
  const state = [
    armed ? 'Armada' : timesSprung === 0 ? 'Desarmada' : 'Sin rearmar',
    ...(timesSprung === 0 ? [] : [`ha saltado ${times(timesSprung)}`]),
    ...(pending ? ['falta aplicar su efecto'] : []),
  ].join(' · ');
  return { state, armed, pending };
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
    return [
      ...answer.zones.map(({ id, kind, cells, clue }) => ({
        id,
        kind: ZONE_KIND_LABELS[kind],
        title: ZONE_KIND_LABELS[kind],
        difficulty: null,
        marks: [],
        cells,
        clue: clue ? clueRow(clue, null) : null,
        trap: null,
        stepped: null,
        canFind: false,
        reveal: null,
      })),
      ...(answer.stirs ?? []).map(({ id, cells }) => ({
        id,
        kind: STIRS,
        title: STIRS,
        difficulty: null,
        marks: [],
        cells,
        clue: null,
        trap: null,
        stepped: null,
        canFind: false,
        reveal: null,
      })),
    ];
  }
  const labelOf = (tokenId: string) =>
    tokens.find(({ id }) => id === tokenId)?.label ?? UNKNOWN_TOKEN;
  const names = (ids: readonly string[], label: (id: string) => string) =>
    [...new Set(ids.map(label))].join(', ');
  const markLines = (marks: readonly ZoneMark[]): MarkLine[] =>
    marks.map((mark) => ({
      tokenId: mark.tokenId,
      text: `${labelOf(mark.tokenId)} ${mark.score} contra ${mark.dc}`,
      found: mark.found,
    }));
  return [
    ...answer.zones.map(({ id, kind, name, dc, cells, marks, clue, trap, stepped }) => ({
      id,
      kind: ZONE_KIND_LABELS[kind],
      title: name === '' ? ZONE_KIND_LABELS[kind] : name,
      difficulty: dc === null ? NO_DIFFICULTY : `CD ${dc}`,
      marks: markLines(marks),
      cells,
      clue: clue ? clueRow(clue, distanceText(clue.feet, unit)) : null,
      trap: trap ? trapRow(trap) : null,
      stepped: stepped && stepped.length > 0 ? `Pisada por ${names(stepped, labelOf)}` : null,
      canFind: dc !== null,
      reveal: null,
    })),
    ...(answer.hiding ?? []).map(({ tokenId, name, dc, cells, marks }) => ({
      id: tokenId,
      kind: HIDING_KIND,
      title: name,
      difficulty: `CD ${dc}`,
      marks: markLines(marks),
      cells,
      clue: null,
      trap: null,
      stepped: null,
      canFind: false,
      reveal: marks.some(({ found }) => found) ? tokenId : null,
    })),
  ];
}

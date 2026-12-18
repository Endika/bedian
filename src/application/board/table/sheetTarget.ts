import type { BoardToken } from '../../../domain/board/BoardToken';
import { SIDE_LABELS } from '../editor/entities';
import { HP_STATE_LABELS, hpMarks } from './hitPointBars';

/** What «Ver ficha» opens: the sheet of a character, the stat block of a creature, or a card with what is known of the token. */
export type SheetTarget =
  | {
      kind: 'character';
      characterId: string;
      label: string;
      /** Whether the sheet is the person's own, read as its owner; the game master reads any other sheet cast at its table. */
      own: boolean;
    }
  | { kind: 'monster'; monsterId: string; label: string }
  | { kind: 'card'; label: string; facts: readonly string[] };

export type SheetViewer = { userId: string; isGm: boolean };

/**
 * What the person sees of a token when they ask for its sheet. The sheet of a character is for its owner
 * and for the game master; the stat block of a creature for the game master alone, as the server never
 * tells a player which creature a token is. Anyone else is shown a card with its name, its side and how hurt it is.
 */
export function sheetTargetOf(token: BoardToken, viewer: SheetViewer): SheetTarget {
  const { label } = token;
  if (token.characterId !== null && (viewer.isGm || token.ownerId === viewer.userId)) {
    return {
      kind: 'character',
      characterId: token.characterId,
      label,
      own: token.ownerId === viewer.userId,
    };
  }
  if (token.monsterId !== null && viewer.isGm) {
    return { kind: 'monster', monsterId: token.monsterId, label };
  }
  const [mark] = hpMarks([token], viewer.isGm);
  return {
    kind: 'card',
    label,
    facts: [
      SIDE_LABELS[token.side],
      ...(mark === undefined
        ? []
        : [
            mark.numbers
              ? `${mark.numbers.current} de ${mark.numbers.max} PG`
              : HP_STATE_LABELS[mark.state],
          ]),
    ],
  };
}

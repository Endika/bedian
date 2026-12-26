import type { BoardToken } from '../../../domain/board/BoardToken';
import { SIDE_LABELS } from '../editor/entities';
import { HP_STATE_LABELS, hpMarks } from './hitPointBars';

export type SheetTarget =
  | {
      kind: 'character';
      characterId: string;
      label: string;
      own: boolean;
    }
  | { kind: 'monster'; monsterId: string; label: string }
  | { kind: 'card'; label: string; facts: readonly string[] };

export type SheetViewer = { userId: string; isGm: boolean };

/**
 * A character's sheet is for owner and game master; a stat block for the game master alone, as
 * players are never told which creature a token is. Others get name, side and how hurt it is.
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

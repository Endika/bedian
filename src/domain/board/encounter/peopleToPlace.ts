import type { BoardToken } from '../BoardToken';
import { MAX_LABEL_LENGTH } from '../GridMap';
import type { WantedPiece } from './placePieces';

/** The people a board still lacks: those with no token of their name on it, whoever put it. */
export function peopleToPlace(
  names: readonly string[],
  tokens: readonly Pick<BoardToken, 'label'>[],
): WantedPiece[] {
  return names.flatMap((name) => {
    const label = [...name].slice(0, MAX_LABEL_LENGTH).join('');
    return tokens.some((token) => token.label === label)
      ? []
      : [{ label, name, monsterId: null, category: 'medium' as const }];
  });
}

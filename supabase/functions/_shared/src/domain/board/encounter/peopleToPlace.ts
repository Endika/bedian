// Generated from src/domain/board/encounter/peopleToPlace.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../BoardToken.ts';
import { MAX_LABEL_LENGTH } from '../GridMap.ts';
import type { WantedPiece } from './placePieces.ts';

/** Somebody of the story who may stand on a board. */
export type PersonOfStory = { name: string; portrait?: string };

/** The people a board still lacks: those with no token of their name on it, nor among the ones about to be put. */
export function peopleToPlace(
  people: readonly PersonOfStory[],
  tokens: readonly Pick<BoardToken, 'label'>[],
): WantedPiece[] {
  return people.flatMap(({ name, portrait }) => {
    const label = [...name].slice(0, MAX_LABEL_LENGTH).join('');
    return tokens.some((token) => token.label === label)
      ? []
      : [
          {
            label,
            name,
            monsterId: null,
            category: 'medium' as const,
            ...(portrait && { portrait }),
          },
        ];
  });
}

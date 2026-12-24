// Generated from src/server/board/preparePlace.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type Creature, foesToPlace } from '../../domain/board/encounter/foesToPlace.ts';
import { type PersonOfStory, peopleToPlace } from '../../domain/board/encounter/peopleToPlace.ts';
import { type PlacedPiece, pieceToken, placeCast } from '../../domain/board/encounter/placePieces.ts';
import type { DossierFoe } from '../../domain/campaign/dossier/Dossier.ts';
import type { PlaceManyReply } from './placeManyHandler.ts';
import type { BoardStore } from './ports.ts';

/** How many foes, which stand hidden, and how many people were put on the board, with how many of each are missing from it. */
export type PreparedPlace = {
  hiddenFoes: number;
  missingFoes: number;
  people: number;
  missingPeople: number;
};

export type PlacePreparerDeps = {
  boards: Pick<BoardStore, 'load'>;
  /** The creatures of the bestiary of a rule profile; none for a profile this server does not know. */
  creaturesOf(profileId: string): Promise<readonly Creature[]>;
  /** The use case that puts several tokens on a board. */
  placeMany(userId: string, body: unknown): Promise<PlaceManyReply>;
};

/**
 * Puts the foes and the people of a place on its board, where `placeCast` chooses. Those that have no room and the
 * creatures the bestiary lacks are counted as missing: the place can be played without them.
 */
export function createPlacePreparer({ boards, creaturesOf, placeMany }: PlacePreparerDeps) {
  return async (
    userId: string,
    boardId: string,
    place: { name: string; foes: readonly DossierFoe[]; people: readonly PersonOfStory[] },
  ): Promise<PreparedPlace> => {
    const board = await boards.load(boardId);
    const countOf = (list: readonly DossierFoe[]) =>
      list.reduce((sum, { count }) => sum + count, 0);
    if (!board) {
      return {
        hiddenFoes: 0,
        missingFoes: countOf(place.foes),
        people: 0,
        missingPeople: place.people.length,
      };
    }
    const { tokens } = board;
    const creatures = await creaturesOf(board.profileId);
    const { wanted: foes, unknown } = foesToPlace(place.foes, tokens, creatures);
    const people = peopleToPlace(place.people, [...tokens, ...foes]);
    const answer = (placed: readonly PlacedPiece[]): PreparedPlace => {
      const standing = placed.filter(({ monsterId }) => monsterId === null).length;
      const hiddenFoes = placed.length - standing;
      return {
        hiddenFoes,
        missingFoes: foes.length + countOf(unknown) - hiddenFoes,
        people: standing,
        missingPeople: people.length - standing,
      };
    };
    const foesLurk = place.foes.length > 0;
    const { placed } = placeCast(board.map, tokens, { name: place.name, foes, people, foesLurk });
    if (placed.length === 0) return answer([]);
    const put = await placeMany(userId, {
      boardId,
      version: board.version,
      tokens: placed.map((piece) => pieceToken(piece, foesLurk)),
    });
    return answer(put.ok ? placed : []);
  };
}

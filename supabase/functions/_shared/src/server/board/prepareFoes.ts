// Generated from src/server/board/prepareFoes.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { MAX_PASTED_TOKENS } from '../../domain/board/BoardToken.ts';
import { type Creature, foesToPlace } from '../../domain/board/encounter/foesToPlace.ts';
import { hiddenFoe, placeFoes } from '../../domain/board/encounter/placeFoes.ts';
import type { DossierFoe } from '../../domain/campaign/dossier/Dossier.ts';
import type { PlaceManyReply } from './placeManyHandler.ts';
import type { BoardStore } from './ports.ts';

/** How many foes went onto the board, and how many are missing from it. */
export type PreparedFoes = { placed: number; missing: number };

export type FoePreparerDeps = {
  boards: Pick<BoardStore, 'load'>;
  /** The creatures of the bestiary of a rule profile; none for a profile this server does not know. */
  creaturesOf(profileId: string): Promise<readonly Creature[]>;
  /** The use case that puts several tokens on a board. */
  placeMany(userId: string, body: unknown): Promise<PlaceManyReply>;
};

/**
 * Puts the foes of a place on its board, hidden, where `placeFoes` chooses. Those that have no room and the creatures the
 * bestiary lacks are counted as missing: the place can be played without them.
 */
export function createFoePreparer({ boards, creaturesOf, placeMany }: FoePreparerDeps) {
  return async (
    userId: string,
    boardId: string,
    place: { name: string; foes: readonly DossierFoe[] },
  ): Promise<PreparedFoes> => {
    const asked = place.foes.reduce((sum, { count }) => sum + count, 0);
    const none = { placed: 0, missing: asked };
    const board = await boards.load(boardId);
    if (!board) return none;
    const { wanted } = foesToPlace(place.foes, board.tokens, await creaturesOf(board.profileId));
    const { placed } = placeFoes(
      board.map,
      board.tokens,
      wanted.slice(0, MAX_PASTED_TOKENS),
      place.name,
    );
    if (placed.length === 0) return none;
    const put = await placeMany(userId, {
      boardId,
      version: board.version,
      tokens: placed.map(hiddenFoe),
    });
    return put.ok ? { placed: placed.length, missing: asked - placed.length } : none;
  };
}

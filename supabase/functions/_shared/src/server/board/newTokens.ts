// Generated from src/server/board/newTokens.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type BoardToken, MAX_BOARD_TOKENS } from '../../domain/board/BoardToken.ts';
import { refusalToPlace } from '../../domain/board/footprint.ts';
import { FOOTPRINT_OF } from '../../domain/board/GridMap.ts';
import type { NewToken } from './boardBody.ts';
import type { CampaignRoles, LoadedBoard } from './ports.ts';

export type NewTokensError = 'owner_not_player' | 'board_full' | 'out_of_bounds' | 'cell_occupied';

const REFUSALS = { out_of_bounds: 'out_of_bounds', occupied: 'cell_occupied' } as const;

/**
 * The tokens a game master asks to put on a board, as the server makes them: with an id of its own, the
 * size of the category, no character, no light and not seen by the party, which is for the sight to
 * say. Every owner must be a player of the campaign, the board must have room for all of them, and
 * each must lie wholly on the map and on neither a token of the board nor one of the others: one that
 * cannot refuses them all. The tokens of the board named in `ignoring` (the ones a cut takes away
 * once these are placed) are not in the way. The ground under them is the game master's to choose.
 */
export async function makeNewTokens(
  board: LoadedBoard,
  roles: CampaignRoles,
  wanted: readonly NewToken[],
  newId: () => string,
  ignoring: readonly string[] = [],
): Promise<{ ok: true; tokens: BoardToken[] } | { ok: false; error: NewTokensError }> {
  const owners = new Set(
    wanted.flatMap((token) => (token.ownerId === null ? [] : [token.ownerId])),
  );
  for (const owner of owners) {
    if ((await roles.roleOf(board.campaignId, owner)) !== 'player') {
      return { ok: false, error: 'owner_not_player' };
    }
  }
  if (board.tokens.length + wanted.length > MAX_BOARD_TOKENS) {
    return { ok: false, error: 'board_full' };
  }
  const standing = board.tokens.filter((token) => !ignoring.includes(token.id));
  const made: BoardToken[] = [];
  for (const token of wanted) {
    const size = FOOTPRINT_OF[token.category];
    const refusal = refusalToPlace(board.map, [...standing, ...made], size, token);
    if (refusal) return { ok: false, error: REFUSALS[refusal] };
    made.push({
      ...token,
      id: newId(),
      size,
      characterId: null,
      light: null,
      visibleToParty: false,
    });
  }
  return { ok: true, tokens: made };
}

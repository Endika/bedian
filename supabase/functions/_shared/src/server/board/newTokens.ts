// Generated from src/server/board/newTokens.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type BoardToken, MAX_BOARD_TOKENS } from '../../domain/board/BoardToken.ts';
import { refusalToPlace } from '../../domain/board/footprint.ts';
import { FOOTPRINT_OF } from '../../domain/board/GridMap.ts';
import { NO_BARS } from '../../domain/board/tokenBars.ts';
import { NO_CONDITIONS, NO_DEATH_SAVES } from '../../domain/board/tokenConditions.ts';
import type { WantedToken } from './boardBody.ts';
import { type CastTokensError, readyTokens } from './castTokens.ts';
import type { Bestiary, CampaignRoles, CastRoster, LoadedBoard } from './ports.ts';
import { withStartingHp } from './startingHp.ts';

export type NewTokensError =
  | 'owner_not_player'
  | 'board_full'
  | 'out_of_bounds'
  | 'cell_occupied'
  | CastTokensError;

const REFUSALS = { out_of_bounds: 'out_of_bounds', occupied: 'cell_occupied' } as const;

/**
 * The tokens a game master asks to put on a board, as the server makes them: with an id of its own, the
 * size of the category, no light and not seen by the party, which is for the sight to
 * say. Every owner must be a player of the campaign, the board must have room for all of them, and
 * each must lie wholly on the map and on neither a token of the board nor one of the others: one that
 * cannot refuses them all. A token may be made from a character (`readyTokens`). The tokens of the board named in `ignoring` (the ones a cut takes away
 * once these are placed) are not in the way. The ground under them is the game master's to choose.
 */
export async function makeNewTokens(
  board: LoadedBoard,
  { roles, roster, bestiary }: { roles: CampaignRoles; roster: CastRoster; bestiary: Bestiary },
  asked: readonly WantedToken[],
  newId: () => string,
  ignoring: readonly string[],
): Promise<{ ok: true; tokens: BoardToken[] } | { ok: false; error: NewTokensError }> {
  const ready = await readyTokens(board, roster, asked, ignoring);
  if (!ready.ok) return ready;
  const wanted = ready.tokens;
  for (const token of wanted) {
    if (token.ownerId === null) continue;
    const role = await roles.roleOf(board.campaignId, token.ownerId);
    // The owner of a token made from a character is the one the server found in its seat: the game master for a seat of the AI.
    const fits = role === 'player' || (role === 'gm' && token.characterId !== null);
    if (!fits) return { ok: false, error: 'owner_not_player' };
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
      light: null,
      copyOf: null,
      cover: null,
      visibleToParty: false,
      hpState: null,
      bars: NO_BARS,
      borderColor: null,
      noticeDc: null,
      portraitAssetId: null,
      conditions: NO_CONDITIONS,
      exhaustion: 0,
      deathSaves: NO_DEATH_SAVES,
    });
  }
  return { ok: true, tokens: await withStartingHp(made, board.profileId, bestiary) };
}

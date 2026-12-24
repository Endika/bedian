import type { BoardToken } from '../../domain/board/BoardToken';
import type { BoardGateway } from '../board/BoardGateway';
import { PARTY_VIEWER } from '../board/table/viewpoints';
import type { Seat } from '../campaign/CampaignSeats';

/**
 * The main characters with a seat and no token on this board, which the person looking may bring to it: their own, or
 * anybody's for whoever made the table. With no party here they wait for the story to have `begun`, which is what takes
 * the party to its first map.
 */
export function newcomersOf(
  seats: readonly Pick<Seat, 'isMe' | 'characters'>[],
  tokens: readonly Pick<BoardToken, 'side' | 'characterId'>[],
  isGm: boolean,
  begun: boolean,
): string[] {
  const here = tokens
    .filter(({ side, characterId }) => side === 'party' && characterId !== null)
    .map(({ characterId }) => characterId);
  if (here.length === 0 && !begun) return [];
  return seats
    .filter(({ isMe }) => isGm || isMe)
    .flatMap(({ characters }) => characters)
    .filter(({ id, principal }) => principal && !here.includes(id))
    .map(({ id }) => id);
}

const TRIES = 3;

/** Asks for the characters that are on no board to be put beside the party, again if the board moved on meanwhile. */
export async function joinParty(
  board: Pick<BoardGateway, 'viewAs' | 'gather'>,
  boardId: string,
): Promise<void> {
  for (let left = TRIES; left > 0; left--) {
    const view = await board.viewAs({ boardId, viewer: PARTY_VIEWER });
    if (!view.ok) return;
    const joined = await board.gather(boardId, view.value.version);
    if (joined.ok || joined.error !== 'stale_version') return;
  }
}

import { type BoardToken, shownFace } from '../../domain/board/BoardToken';
import type { TokenSide } from '../../domain/board/GridMap';
import type { Seat } from '../campaign/CampaignSeats';

/** What the translucent piece that follows the die shows of the roller. */
export type RollerPiece = { label: string; side: TokenSide };

type Roller = { actorId: string; actorTokenId?: string | null | undefined };

/**
 * The piece of whoever rolls: the token the roll names, else the main character of their seat, else
 * the party token they move. A game master with no seat, or a person with no piece on the board, has none.
 */
export function rollerPiece(
  roller: Roller,
  tokens: readonly BoardToken[],
  seats: readonly Seat[],
): RollerPiece | null {
  const principal = seats
    .find((seat) => seat.userId === roller.actorId)
    ?.characters.find((character) => character.principal);
  const token =
    tokens.find((candidate) => candidate.id === roller.actorTokenId) ??
    tokens.find((candidate) => principal && candidate.characterId === principal.id) ??
    tokens.find((candidate) => candidate.side === 'party' && candidate.ownerId === roller.actorId);
  if (!token) return null;
  const { label, side } = shownFace(token);
  return { label, side };
}

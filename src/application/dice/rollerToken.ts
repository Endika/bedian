import { type BoardToken, shownFace } from '../../domain/board/BoardToken';
import type { TokenSide } from '../../domain/board/GridMap';
import { shownFaceKey } from '../assets/portraitFace';
import type { Seat } from '../campaign/CampaignSeats';

/** What the piece that follows the die shows of the roller. */
export type RollerPiece = {
  label: string;
  side: TokenSide;
  /** The key its picture is looked up by; null when it has none. */
  face: string | null;
};

function ownPiece(
  roller: Roller,
  tokens: readonly BoardToken[],
  seats: readonly Seat[],
): BoardToken | undefined {
  const principal = seats
    .find((seat) => seat.userId === roller.actorId)
    ?.characters.find((character) => character.principal);
  return (
    tokens.find((candidate) => principal && candidate.characterId === principal.id) ??
    tokens.find((candidate) => candidate.side === 'party' && candidate.ownerId === roller.actorId)
  );
}

type Roller = { actorId: string; actorTokenId?: string | null | undefined };

/**
 * The piece of whoever rolls: the token the roll names, and no other when it is not in view; if it
 * names none, the main character of their seat, else the party token they move. A game master with
 * no seat, or a person with no piece on the board, has none.
 */
export function rollerPiece(
  roller: Roller,
  tokens: readonly BoardToken[],
  seats: readonly Seat[],
): RollerPiece | null {
  const named = roller.actorTokenId;
  const token = named
    ? tokens.find((candidate) => candidate.id === named)
    : ownPiece(roller, tokens, seats);
  if (!token) return null;
  const { label, side } = shownFace(token);
  return { label, side, face: shownFaceKey(token) };
}

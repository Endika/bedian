import type { Seat } from '../campaign/CampaignSeats';
import type { GameActor } from '../gamelog/GameEvent';

/** How many speaker colours the palette has; a table has at most as many seats. */
const SPEAKER_COLOURS = 8;

/** The colour of a speaker: the game master's gold, a neutral grey, or one of the palette by number. */
export type Tint = 'gm' | 'neutral' | `${number}`;

/** How a speaker is shown: its colour, and whether it is the person looking. */
export type Look = { tint: Tint; you: boolean };

/** Who wrote a line: the actor of the event, and the token it was said through, if any. */
export type Author = {
  actor: GameActor;
  tokenId?: string;
  /** Whether it is what the token did in a fight, which is not said by whoever rolled for it. */
  acts?: boolean;
};

/** The part of a token that tells whose it is. */
export type TokenVoice = {
  id: string;
  side: string;
  ownerId: string | null;
  characterId: string | null;
};

type SeatVoice = Pick<Seat, 'id' | 'position' | 'userId' | 'characters'>;

export type Speakers = {
  /** How the chat shows a line: the token it was said through when it is known, else its actor. */
  ofAuthor(author: Author): Look;
  /** How a bubble over a token is shown. */
  ofToken(tokenId: string): Look;
};

const GAME_MASTER: Look = { tint: 'gm', you: false };

/**
 * The colours of a table. The game master and everything it voices is gold. Each seat has the colour
 * of its place in the seat order (position, then id), so two seats never share one while there are
 * `SPEAKER_COLOURS` or fewer; a seat with no character, and a person with no seat, are grey. A token
 * belongs to the seat that plays its character, else to the seat of its owner (grey when the owner
 * has none), and a token of the party that nobody owns is the game master's, as is what
 * the person who directs says or owns from no seat, so a person and their
 * character's token have the same colour in the chat and over the board.
 */
export function createSpeakers(table: {
  seats: readonly SeatVoice[];
  tokens: readonly TokenVoice[];
  viewerId: string;
  /** Who directs the table, once known. */
  gmId?: string | null;
}): Speakers {
  const { seats, tokens, viewerId, gmId } = table;
  const ranked = [...seats].sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
  const seatLook = (seat: SeatVoice): Look => ({
    tint:
      seat.characters.length === 0
        ? 'neutral'
        : `${(ranked.findIndex(({ id }) => id === seat.id) % SPEAKER_COLOURS) + 1}`,
    you: seat.userId === viewerId,
  });
  const withoutSeat = (userId: string): Look => ({
    tint: userId === gmId ? 'gm' : 'neutral',
    you: userId === viewerId,
  });
  const tokenLook = (token: TokenVoice): Look => {
    if (token.side !== 'party') return GAME_MASTER;
    const seat =
      seats.find(({ characters }) => characters.some(({ id }) => id === token.characterId)) ??
      seats.find(({ userId }) => token.ownerId !== null && userId === token.ownerId);
    if (seat) return seatLook(seat);
    if (token.ownerId === null) return GAME_MASTER;
    return withoutSeat(token.ownerId);
  };
  const known = (id: string | undefined): Look | null => {
    const token = tokens.find((candidate) => candidate.id === id);
    return token ? tokenLook(token) : null;
  };
  const actorLook = (actor: GameActor): Look => {
    if (actor.kind === 'ai_gm') return GAME_MASTER;
    if (actor.kind === 'companion') {
      const seat = seats.find(({ id }) => id === actor.seatId);
      return seat ? seatLook(seat) : { tint: 'neutral', you: false };
    }
    const seat = seats.find(({ userId }) => userId === actor.userId);
    return seat ? seatLook(seat) : withoutSeat(actor.userId);
  };
  return {
    ofToken: (tokenId) => known(tokenId) ?? GAME_MASTER,
    ofAuthor({ actor, tokenId, acts = false }) {
      const author = actorLook(actor);
      const spoken = known(tokenId);
      return spoken ? { tint: spoken.tint, you: (author.you && !acts) || spoken.you } : author;
    },
  };
}

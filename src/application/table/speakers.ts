import type { Seat } from '../campaign/CampaignSeats';
import type { GameActor } from '../gamelog/GameEvent';

/** A table has at most as many seats. */
const SPEAKER_COLOURS = 8;

export type Tint = 'gm' | 'neutral' | `${number}`;

export type Look = { tint: Tint; you: boolean };

export type Author = {
  actor: GameActor;
  tokenId?: string;
  /** What the token did in a fight, not said by whoever rolled. */
  acts?: boolean;
};

export type TokenVoice = {
  id: string;
  side: string;
  ownerId: string | null;
  characterId: string | null;
};

type SeatVoice = Pick<Seat, 'id' | 'position' | 'userId' | 'characters'>;

export type Speakers = {
  ofAuthor(author: Author): Look;
  ofToken(tokenId: string): Look;
};

const GAME_MASTER: Look = { tint: 'gm', you: false };

/**
 * Game master and its voices are gold. Seats are coloured by (position, id), unique up to
 * `SPEAKER_COLOURS`; grey for no character or seat. A token belongs to the seat playing its
 * character, else its owner's; an unowned party token and the director's seatless lines are the
 * game master's.
 */
export function createSpeakers(table: {
  seats: readonly SeatVoice[];
  tokens: readonly TokenVoice[];
  viewerId: string;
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

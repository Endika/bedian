// Generated from src/application/campaign/CampaignSeats.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** A table has at most this many seats; the database enforces the same figure. */
export const SEAT_LIMIT = 8;

/** How long an invitation works, in days. */
export const INVITE_DAYS = 7;

export type SeatController = 'player' | 'ai';

export type SeatError =
  | 'forbidden'
  | 'invalid'
  | 'too_many'
  | 'invalid_invitation'
  | 'network'
  | 'unknown';

export type SeatResult<T> = { ok: true; value: T } | { ok: false; error: SeatError };

/** A seat as the members of its table see it: who sits there and under which character. */
export type Seat = {
  id: string;
  controller: SeatController;
  /** 1 for the first seat; the order in which the table lists them. */
  position: number;
  /** Null for a free seat and for an AI seat. */
  userId: string | null;
  displayName: string | null;
  characterId: string | null;
  characterName: string | null;
  /** Whether the person asking is the one sitting here. */
  isMe: boolean;
};

/** A seat of the signed in person as the export of their data shows it. */
export type ExportedSeat = {
  campaignId: string;
  controller: SeatController;
  position: number;
  characterId: string | null;
};

/**
 * The seats of the campaigns the signed in person belongs to. Only the gm of a table adds, removes,
 * empties or invites to its seats; only the person in a seat picks its character or leaves it.
 */
export type CampaignSeats = {
  /** The seats of a table the person belongs to, in order; for any other table, `forbidden`. */
  list(campaignId: string): Promise<SeatResult<readonly Seat[]>>;
  /** Past `SEAT_LIMIT` seats, `too_many`; a controller other than the two, `invalid`. */
  addSeat(campaignId: string, controller: SeatController): Promise<SeatResult<string>>;
  /** Also takes out the person who sat there. */
  removeSeat(seatId: string): Promise<SeatResult<null>>;
  /**
   * The token of a new invitation to a free person seat, valid for `INVITE_DAYS` days and for one
   * use; it cancels the earlier open ones of that seat. An AI seat or a taken one is `invalid`.
   */
  createInvite(seatId: string): Promise<SeatResult<string>>;
  /** Sits the signed in person at the invited seat and gives the campaign. Every refusal is `invalid_invitation`. */
  acceptInvite(token: string): Promise<SeatResult<string>>;
  /** Only the person in the seat, with a character of theirs from the campaign's ruleset; null clears it. */
  setSeatCharacter(seatId: string, characterId: string | null): Promise<SeatResult<null>>;
  /** The person in the seat gives it up, and with it their place at the table. */
  leaveSeat(seatId: string): Promise<SeatResult<null>>;
  /** The gm empties a person seat; an AI seat is `invalid`. */
  releaseSeat(seatId: string): Promise<SeatResult<null>>;
  /** The seats the person sits in, for the export of their data. */
  exportMine(): Promise<SeatResult<readonly ExportedSeat[]>>;
};

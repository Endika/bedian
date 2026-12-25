// Generated from src/application/campaign/CampaignSeats.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** A table has at most this many seats; the database enforces the same figure. */
export const SEAT_LIMIT = 8;

/** How long an invitation works, in days. */
export const INVITE_DAYS = 7;

/** What a character with no name on its sheet is called. */
export const UNNAMED_CHARACTER = 'Sin nombre';

export type SeatController = 'player' | 'ai';

export type SeatError =
  | 'forbidden'
  | 'invalid'
  | 'too_many'
  | 'invalid_invitation'
  | 'own_campaign'
  | 'network'
  | 'unknown';

export type SeatResult<T> = { ok: true; value: T } | { ok: false; error: SeatError };

/** A character cast in a seat; the seat's `principal` one is the main character of whoever sits there. */
export type SeatCharacter = {
  id: string;
  name: string;
  principal: boolean;
  /** Told to the gm alone: it came to this table with no hit points left, from another campaign. */
  fallen?: true;
};

/** A sheet the gm may cast in a seat: one of the person sitting there, or the gm's own for an AI seat. */
export type Castable = { seatId: string; characterId: string; name: string };

/** A seat as the members of its table see it: who sits there and which characters they play, the principal first. */
export type Seat = {
  id: string;
  controller: SeatController;
  /** 1 for the first seat; the order in which the table lists them. */
  position: number;
  /** Null for a free seat and for an AI seat. */
  userId: string | null;
  displayName: string | null;
  characters: readonly SeatCharacter[];
  /** Whether the person asking is the one sitting here. */
  isMe: boolean;
};

/** A seat of the signed in person as the export of their data shows it. */
export type ExportedSeat = {
  campaignId: string;
  controller: SeatController;
  position: number;
  characters: readonly { id: string; principal: boolean }[];
};

/**
 * The seats of the campaigns the signed in person belongs to. Only the gm of a table adds, removes,
 * empties, invites to or casts its seats; only the person in a seat leaves it.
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
  /**
   * Sits the signed in person at the invited seat and gives the campaign. Every refusal is
   * `invalid_invitation`, except the gm of that very table opening a valid one: `own_campaign`.
   */
  acceptInvite(token: string): Promise<SeatResult<string>>;
  /**
   * The gm sits at a free person seat of their own table, with no invitation, to play there. Only
   * the gm; an AI seat, a taken one, or a second seat for the gm is `invalid`.
   */
  takeSeat(seatId: string): Promise<SeatResult<null>>;
  /**
   * The gm casts a character of the person in the seat (the gm's own for an AI seat), from the
   * campaign's ruleset. The first one cast is the principal. A sheet already cast in another seat
   * of the table is `invalid`; someone else's sheet is `forbidden`.
   */
  assignCharacter(seatId: string, characterId: string): Promise<SeatResult<null>>;
  /**
   * The person in a seat casts one of their own characters there, as its principal, when the seat
   * has none yet; after that the seat is the gm's to change. Another person's seat or sheet is
   * `forbidden`; a sheet of another ruleset, already cast elsewhere or on a seat that has one, `invalid`.
   */
  pickCharacter(seatId: string, characterId: string): Promise<SeatResult<null>>;
  /** The gm takes a character out of a seat; if it was the principal, the one cast longest takes over. */
  unassignCharacter(seatId: string, characterId: string): Promise<SeatResult<null>>;
  /** The gm makes a character cast in the seat its principal; one not cast there is `invalid`. */
  setPrincipal(seatId: string, characterId: string): Promise<SeatResult<null>>;
  /**
   * The gm gives hit points to a character of the seat that came with none left; one that has some, or that
   * fell while playing at this table, is `invalid`.
   */
  healArrival(seatId: string, characterId: string, hitPoints: number): Promise<SeatResult<null>>;
  /** The gm's view of what each seat may be cast with: names only, never the sheets. */
  listCastable(campaignId: string): Promise<SeatResult<readonly Castable[]>>;
  /** The person in the seat gives it up, and with it their place at the table. */
  leaveSeat(seatId: string): Promise<SeatResult<null>>;
  /** The gm empties a person seat; an AI seat is `invalid`. */
  releaseSeat(seatId: string): Promise<SeatResult<null>>;
  /** The seats the person sits in, for the export of their data. */
  exportMine(): Promise<SeatResult<readonly ExportedSeat[]>>;
};

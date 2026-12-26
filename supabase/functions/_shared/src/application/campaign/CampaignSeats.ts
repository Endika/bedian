// Generated from src/application/campaign/CampaignSeats.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
export const SEAT_LIMIT = 8;

export const INVITE_DAYS = 7;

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

export type SeatCharacter = {
  id: string;
  name: string;
  principal: boolean;
  /** Told to the gm alone: it arrived with no hit points, from another campaign. */
  fallen?: true;
};

export type Castable = { seatId: string; characterId: string; name: string };

export type Seat = {
  id: string;
  controller: SeatController;
  /** Starts at 1. */
  position: number;
  userId: string | null;
  displayName: string | null;
  characters: readonly SeatCharacter[];
  isMe: boolean;
};

export type ExportedSeat = {
  campaignId: string;
  controller: SeatController;
  position: number;
  characters: readonly { id: string; principal: boolean }[];
};

export type CampaignSeats = {
  list(campaignId: string): Promise<SeatResult<readonly Seat[]>>;
  /** `too_many` past `SEAT_LIMIT`; `invalid` for an unknown controller. */
  addSeat(campaignId: string, controller: SeatController): Promise<SeatResult<string>>;
  removeSeat(seatId: string): Promise<SeatResult<null>>;
  /** One use, `INVITE_DAYS` days; cancels the seat's earlier ones. AI or taken seat: `invalid`. */
  createInvite(seatId: string): Promise<SeatResult<string>>;
  /**
   * Returns the campaign. Refusals are all `invalid_invitation`, except the table's own gm:
   * `own_campaign`.
   */
  acceptInvite(token: string): Promise<SeatResult<string>>;
  /** Gm only, no invitation. An AI or taken seat, or a second one, is `invalid`. */
  takeSeat(seatId: string): Promise<SeatResult<null>>;
  /**
   * Same ruleset as the campaign; the first cast is the principal. Already in another seat:
   * `invalid`; someone else's sheet: `forbidden`.
   */
  assignCharacter(seatId: string, characterId: string): Promise<SeatResult<null>>;
  /**
   * Only while the seat has none; then it is the gm's to change. Another's seat or sheet:
   * `forbidden`; other ruleset, cast elsewhere or seat taken: `invalid`.
   */
  pickCharacter(seatId: string, characterId: string): Promise<SeatResult<null>>;
  /** Gm only. If it was principal, the one cast longest takes over. */
  unassignCharacter(seatId: string, characterId: string): Promise<SeatResult<null>>;
  /** Gm only; one not cast there is `invalid`. */
  setPrincipal(seatId: string, characterId: string): Promise<SeatResult<null>>;
  /** Gm only. `invalid` if it has hit points or fell at this table. */
  healArrival(seatId: string, characterId: string, hitPoints: number): Promise<SeatResult<null>>;
  listCastable(campaignId: string): Promise<SeatResult<readonly Castable[]>>;
  leaveSeat(seatId: string): Promise<SeatResult<null>>;
  /** Gm only; an AI seat is `invalid`. */
  releaseSeat(seatId: string): Promise<SeatResult<null>>;
  exportMine(): Promise<SeatResult<readonly ExportedSeat[]>>;
};

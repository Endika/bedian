import type {
  CampaignSeats,
  ExportedSeat,
  Seat,
  SeatController,
  SeatError,
} from '../../application/campaign/CampaignSeats';
import {
  attempt as attemptOf,
  type Failure,
  failure as failureOf,
  mapInviteError,
  mapSeatError,
} from './errors';

export type SeatRow = {
  id: string;
  controller: SeatController;
  position: number;
  user_id: string | null;
  display_name: string | null;
  character_id: string | null;
  character_name: string | null;
  is_me: boolean;
};

export type ExportedSeatRow = {
  campaign_id: string;
  controller: SeatController;
  position: number;
  character_id: string | null;
};

type Reply<T> = PromiseLike<{ data: T | null; error: unknown }>;

export type SupabaseSeatsApi = {
  rpc(fn: 'list_seats', args: { p_campaign: string }): Reply<SeatRow[]>;
  rpc(fn: 'export_seats'): Reply<ExportedSeatRow[]>;
  rpc(fn: 'add_seat', args: { p_campaign: string; p_controller: string }): Reply<string>;
  rpc(fn: 'create_invite', args: { p_seat: string }): Reply<string>;
  rpc(fn: 'accept_invite', args: { p_token: string }): Reply<string>;
  rpc(
    fn: 'set_seat_character',
    args: { p_seat: string; p_character: string | null },
  ): Reply<unknown>;
  rpc(fn: 'remove_seat' | 'leave_seat' | 'release_seat', args: { p_seat: string }): Reply<unknown>;
};

const failure = (error: unknown): Failure<SeatError> => failureOf(error, mapSeatError);
const attempt = <T>(run: () => Promise<T>) => attemptOf(run, mapSeatError);

const isText = (value: unknown): value is string => typeof value === 'string';
const isTextOrNull = (value: unknown): value is string | null => value === null || isText(value);
const isController = (value: unknown): value is SeatController =>
  value === 'player' || value === 'ai';
const isPosition = (value: unknown): value is number =>
  Number.isInteger(value) && Number(value) >= 1;

function toSeat(row: SeatRow): Seat | null {
  const {
    id,
    controller,
    position,
    user_id: userId,
    display_name: displayName,
    character_id: characterId,
    character_name: characterName,
    is_me: isMe,
  } = row;
  if (
    !isText(id) ||
    !isController(controller) ||
    !isPosition(position) ||
    !isTextOrNull(userId) ||
    !isTextOrNull(displayName) ||
    !isTextOrNull(characterId) ||
    !isTextOrNull(characterName) ||
    typeof isMe !== 'boolean'
  ) {
    return null;
  }
  return { id, controller, position, userId, displayName, characterId, characterName, isMe };
}

function toExported(row: ExportedSeatRow): ExportedSeat | null {
  const { campaign_id: campaignId, controller, position, character_id: characterId } = row;
  if (
    !isText(campaignId) ||
    !isController(controller) ||
    !isPosition(position) ||
    !isTextOrNull(characterId)
  ) {
    return null;
  }
  return { campaignId, controller, position, characterId };
}

function mapRows<Row, Out>(rows: readonly Row[], convert: (row: Row) => Out | null) {
  const mapped: Out[] = [];
  for (const row of rows) {
    const converted = convert(row);
    if (!converted) return failure(null);
    mapped.push(converted);
  }
  return { ok: true, value: mapped } as const;
}

export function createSupabaseSeats(api: SupabaseSeatsApi): CampaignSeats {
  /** A call that answers with nothing but whether it worked. */
  const done = (
    run: () => Reply<unknown>,
  ): Promise<{ ok: true; value: null } | Failure<SeatError>> =>
    attempt(async () => {
      const { error } = await run();
      return error ? failure(error) : { ok: true, value: null };
    });

  /** A call that answers with one text: an id or a token. */
  const text = (
    run: () => Reply<string>,
    map: (error: unknown) => SeatError,
  ): Promise<{ ok: true; value: string } | Failure<SeatError>> =>
    attempt(async () => {
      const { data, error } = await run();
      if (error) return failureOf(error, map);
      return isText(data) && data !== '' ? { ok: true, value: data } : failure(null);
    });

  return {
    list: (campaignId) =>
      attempt(async () => {
        const { data, error } = await api.rpc('list_seats', { p_campaign: campaignId });
        return error || !data ? failure(error) : mapRows(data, toSeat);
      }),

    addSeat: (campaignId, controller) =>
      text(
        () => api.rpc('add_seat', { p_campaign: campaignId, p_controller: controller }),
        mapSeatError,
      ),

    removeSeat: (seatId) => done(() => api.rpc('remove_seat', { p_seat: seatId })),

    createInvite: (seatId) =>
      text(() => api.rpc('create_invite', { p_seat: seatId }), mapSeatError),

    acceptInvite: (token) =>
      text(() => api.rpc('accept_invite', { p_token: token }), mapInviteError),

    setSeatCharacter: (seatId, characterId) =>
      done(() => api.rpc('set_seat_character', { p_seat: seatId, p_character: characterId })),

    leaveSeat: (seatId) => done(() => api.rpc('leave_seat', { p_seat: seatId })),

    releaseSeat: (seatId) => done(() => api.rpc('release_seat', { p_seat: seatId })),

    exportMine: () =>
      attempt(async () => {
        const { data, error } = await api.rpc('export_seats');
        return error || !data ? failure(error) : mapRows(data, toExported);
      }),
  };
}

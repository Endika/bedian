import {
  type CampaignSeats,
  type Castable,
  type ExportedSeat,
  type Seat,
  type SeatCharacter,
  type SeatController,
  type SeatError,
  UNNAMED_CHARACTER,
} from '../../application/campaign/CampaignSeats';
import { isObject } from '../../domain/shared/schema';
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
  characters: unknown;
  is_me: boolean;
};

export type CastableRow = { seat_id: string; character_id: string; character_name: string | null };

export type ExportedSeatRow = {
  campaign_id: string;
  controller: SeatController;
  position: number;
  characters: unknown;
};

type Reply<T> = PromiseLike<{ data: T | null; error: unknown }>;

export type SupabaseSeatsApi = {
  rpc(fn: 'list_seats', args: { p_campaign: string }): Reply<SeatRow[]>;
  rpc(fn: 'export_seats'): Reply<ExportedSeatRow[]>;
  rpc(fn: 'list_castable_characters', args: { p_campaign: string }): Reply<CastableRow[]>;
  rpc(fn: 'add_seat', args: { p_campaign: string; p_controller: string }): Reply<string>;
  rpc(fn: 'create_invite', args: { p_seat: string }): Reply<string>;
  rpc(fn: 'accept_invite', args: { p_token: string }): Reply<string>;
  rpc(
    fn:
      | 'assign_seat_character'
      | 'pick_seat_character'
      | 'unassign_seat_character'
      | 'set_principal_character',
    args: { p_seat: string; p_character: string },
  ): Reply<unknown>;
  rpc(
    fn: 'heal_seat_character',
    args: { p_seat: string; p_character: string; p_hit_points: number },
  ): Reply<unknown>;
  rpc(
    fn: 'remove_seat' | 'leave_seat' | 'release_seat' | 'take_seat',
    args: { p_seat: string },
  ): Reply<unknown>;
};

const failure = (error: unknown): Failure<SeatError> => failureOf(error, mapSeatError);
const attempt = <T>(run: () => Promise<T>) => attemptOf(run, mapSeatError);

const isText = (value: unknown): value is string => typeof value === 'string';
const isTextOrNull = (value: unknown): value is string | null => value === null || isText(value);
const isController = (value: unknown): value is SeatController =>
  value === 'player' || value === 'ai';
const isPosition = (value: unknown): value is number =>
  Number.isInteger(value) && Number(value) >= 1;

/** Reads the characters the database lists for a seat; one that does not fit makes the whole list unusable. */
function toCast<Out>(value: unknown, convert: (item: Record<string, unknown>) => Out | null) {
  if (!Array.isArray(value)) return null;
  const cast: Out[] = [];
  for (const item of value) {
    const converted = isObject(item) ? convert(item) : null;
    if (converted === null) return null;
    cast.push(converted);
  }
  return cast;
}

const toSeatCharacter = ({
  id,
  name,
  principal,
  fallen,
}: Record<string, unknown>): SeatCharacter | null =>
  isText(id) && isTextOrNull(name) && typeof principal === 'boolean'
    ? {
        id,
        name: name ?? UNNAMED_CHARACTER,
        principal,
        ...(fallen === true && { fallen }),
      }
    : null;

const toExportedCharacter = ({ id, principal }: Record<string, unknown>) =>
  isText(id) && typeof principal === 'boolean' ? { id, principal } : null;

function toSeat(row: SeatRow): Seat | null {
  const {
    id,
    controller,
    position,
    user_id: userId,
    display_name: displayName,
    characters: rawCharacters,
    is_me: isMe,
  } = row;
  const characters = toCast(rawCharacters, toSeatCharacter);
  if (
    !isText(id) ||
    !isController(controller) ||
    !isPosition(position) ||
    !isTextOrNull(userId) ||
    !isTextOrNull(displayName) ||
    characters === null ||
    typeof isMe !== 'boolean'
  ) {
    return null;
  }
  return { id, controller, position, userId, displayName, characters, isMe };
}

function toExported(row: ExportedSeatRow): ExportedSeat | null {
  const { campaign_id: campaignId, controller, position, characters: rawCharacters } = row;
  const characters = toCast(rawCharacters, toExportedCharacter);
  if (!isText(campaignId) || !isController(controller) || !isPosition(position) || !characters) {
    return null;
  }
  return { campaignId, controller, position, characters };
}

function toCastable(row: CastableRow): Castable | null {
  const { seat_id: seatId, character_id: characterId, character_name: name } = row;
  return isText(seatId) && isText(characterId) && isTextOrNull(name)
    ? { seatId, characterId, name: name ?? UNNAMED_CHARACTER }
    : null;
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

    assignCharacter: (seatId, characterId) =>
      done(() => api.rpc('assign_seat_character', { p_seat: seatId, p_character: characterId })),

    pickCharacter: (seatId, characterId) =>
      done(() => api.rpc('pick_seat_character', { p_seat: seatId, p_character: characterId })),

    unassignCharacter: (seatId, characterId) =>
      done(() => api.rpc('unassign_seat_character', { p_seat: seatId, p_character: characterId })),

    setPrincipal: (seatId, characterId) =>
      done(() => api.rpc('set_principal_character', { p_seat: seatId, p_character: characterId })),

    healArrival: (seatId, characterId, hitPoints) =>
      done(() =>
        api.rpc('heal_seat_character', {
          p_seat: seatId,
          p_character: characterId,
          p_hit_points: hitPoints,
        }),
      ),

    listCastable: (campaignId) =>
      attempt(async () => {
        const { data, error } = await api.rpc('list_castable_characters', {
          p_campaign: campaignId,
        });
        return error || !data ? failure(error) : mapRows(data, toCastable);
      }),

    takeSeat: (seatId) => done(() => api.rpc('take_seat', { p_seat: seatId })),

    leaveSeat: (seatId) => done(() => api.rpc('leave_seat', { p_seat: seatId })),

    releaseSeat: (seatId) => done(() => api.rpc('release_seat', { p_seat: seatId })),

    exportMine: () =>
      attempt(async () => {
        const { data, error } = await api.rpc('export_seats');
        return error || !data ? failure(error) : mapRows(data, toExported);
      }),
  };
}

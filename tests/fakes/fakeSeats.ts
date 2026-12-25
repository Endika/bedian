import {
  type CampaignSeats,
  type Castable,
  type ExportedSeat,
  INVITE_DAYS,
  SEAT_LIMIT,
  type Seat,
  type SeatCharacter,
  type SeatController,
  type SeatError,
  type SeatResult,
} from '../../src/application/campaign/CampaignSeats';
import type { FakeCampaignStore } from './fakeCampaigns';
import type { FakeCharacterStore } from './fakeCharacters';

type SeatRow = {
  id: string;
  campaignId: string;
  controller: SeatController;
  userId: string | null;
  /** What the database keeps in `seat_characters`: in the order they were cast. */
  cast: { characterId: string; principal: boolean }[];
  position: number;
};

type InviteRow = { seatId: string; expiresAt: number; used: boolean };

type FakeSeatsOptions = {
  campaigns: FakeCampaignStore;
  characters: FakeCharacterStore;
  /** The names the table shows for people; the id itself when there is none. */
  names?: Record<string, string>;
  /** The time the invitations measure their life by. */
  now?: () => number;
  failWith?: SeatError;
};

export type FakeSeatStore = {
  as(userId: string): CampaignSeats;
  /** Moves the clock the invitations expire by. */
  advance(milliseconds: number): void;
  /** The seats of a campaign, as the database holds them. */
  rows(campaignId: string): readonly SeatRow[];
  calls: string[];
};

const DAY = 24 * 60 * 60 * 1000;
const NOT_ALLOWED = { ok: false, error: 'forbidden' } as const;
const INVALID = { ok: false, error: 'invalid' } as const;
const REFUSED = { ok: false, error: 'invalid_invitation' } as const;
const OWN_CAMPAIGN = { ok: false, error: 'own_campaign' } as const;
const NOTHING = { ok: true, value: null } as const;

const pad = (n: number, width: number) => String(n).padStart(width, '0');

/**
 * An in-memory store with the rules of the functions behind the Supabase adapter: roles come from
 * the campaigns, a person has one seat per table, a table has at most eight, AI seats never get
 * people, and an invitation works once and for seven days.
 */
export function createFakeSeatStore(options: FakeSeatsOptions): FakeSeatStore {
  const { campaigns, characters } = options;
  const failure = options.failWith ? ({ ok: false, error: options.failWith } as const) : null;
  const seats = new Map<string, SeatRow>();
  const invites = new Map<string, InviteRow>();
  const calls: string[] = [];
  let offset = 0;
  let seatCount = 0;
  let tokenCount = 0;
  const now = () => (options.now ?? Date.now)() + offset;

  const inCampaign = (campaignId: string) =>
    [...seats.values()]
      .filter((seat) => seat.campaignId === campaignId)
      .sort((a, b) => a.position - b.position);

  const dropOpenInvites = (seatId: string) => {
    for (const [token, invite] of invites) {
      if (invite.seatId === seatId && !invite.used) invites.delete(token);
    }
  };

  const free = (seat: SeatRow) => {
    if (seat.userId !== null) campaigns.dropMember(seat.campaignId, seat.userId);
    seat.userId = null;
    seat.cast = [];
  };

  const nameOf = async (userId: string | null): Promise<string | null> =>
    userId === null ? null : (options.names?.[userId] ?? userId);

  const nameOfCharacter = (characterId: string): string => characters.nameOf(characterId);

  const castOf = (seat: SeatRow, toGm = false): SeatCharacter[] =>
    [...seat.cast]
      .sort((a, b) => Number(b.principal) - Number(a.principal))
      .map(({ characterId, principal }) => ({
        id: characterId,
        name: nameOfCharacter(characterId),
        principal,
        ...(toGm && characters.hitPointsOf(characterId) === 0 && { fallen: true as const }),
      }));

  const cast = (seat: SeatRow, player: string | null, characterId: string): SeatResult<null> => {
    if (player === null || characters.ownerOf(characterId) !== player) return NOT_ALLOWED;
    if (characters.profileOf(characterId) !== campaigns.profileOf(seat.campaignId)) return INVALID;
    const elsewhere = inCampaign(seat.campaignId).some(
      (other) => other.id !== seat.id && other.cast.some((one) => one.characterId === characterId),
    );
    if (elsewhere) return INVALID;
    if (!seat.cast.some((one) => one.characterId === characterId)) {
      seat.cast.push({ characterId, principal: seat.cast.length === 0 });
    }
    return NOTHING;
  };

  return {
    calls,
    advance: (milliseconds) => {
      offset += milliseconds;
    },
    rows: (campaignId) => inCampaign(campaignId).map((seat) => ({ ...seat })),

    as(userId) {
      const gmOf = (campaignId: string) => campaigns.roleOf(campaignId, userId) === 'gm';
      const call = <T>(name: string, run: () => Promise<SeatResult<T>> | SeatResult<T>) => {
        calls.push(`${name}:${userId}`);
        return Promise.resolve(failure ?? run());
      };

      return {
        list: (campaignId) =>
          call('list', async () => {
            if (!campaigns.roleOf(campaignId, userId)) return NOT_ALLOWED;
            const listed: Seat[] = [];
            for (const seat of inCampaign(campaignId)) {
              listed.push({
                id: seat.id,
                controller: seat.controller,
                position: seat.position,
                userId: seat.userId,
                displayName: await nameOf(seat.userId),
                characters: castOf(seat, gmOf(campaignId)),
                isMe: seat.userId === userId,
              });
            }
            return { ok: true, value: listed };
          }),

        addSeat: (campaignId, controller) =>
          call('addSeat', () => {
            if (!gmOf(campaignId)) return NOT_ALLOWED;
            const existing = inCampaign(campaignId);
            if (existing.length >= SEAT_LIMIT) return { ok: false, error: 'too_many' };
            if (controller !== 'player' && controller !== 'ai') return INVALID;
            seatCount += 1;
            const id = `5ea70000-0000-4000-8000-${pad(seatCount, 12)}`;
            const position = Math.max(0, ...existing.map((seat) => seat.position)) + 1;
            seats.set(id, {
              id,
              campaignId,
              controller,
              userId: null,
              cast: [],
              position,
            });
            return { ok: true, value: id };
          }),

        removeSeat: (seatId) =>
          call('removeSeat', () => {
            const seat = seats.get(seatId);
            if (!seat || !gmOf(seat.campaignId)) return NOT_ALLOWED;
            free(seat);
            seats.delete(seatId);
            dropOpenInvites(seatId);
            return NOTHING;
          }),

        createInvite: (seatId) =>
          call('createInvite', () => {
            const seat = seats.get(seatId);
            if (!seat || !gmOf(seat.campaignId)) return NOT_ALLOWED;
            if (seat.controller !== 'player' || seat.userId !== null) return INVALID;
            dropOpenInvites(seatId);
            tokenCount += 1;
            const token = `${'T'.repeat(30)}${pad(tokenCount, 13)}`;
            invites.set(token, { seatId, expiresAt: now() + INVITE_DAYS * DAY, used: false });
            return { ok: true, value: token };
          }),

        acceptInvite: (token) =>
          call('acceptInvite', () => {
            const invite = invites.get(token);
            const seat = invite ? seats.get(invite.seatId) : undefined;
            if (!invite || !seat || invite.used || invite.expiresAt <= now()) return REFUSED;
            if (gmOf(seat.campaignId)) return OWN_CAMPAIGN;
            if (
              seat.controller !== 'player' ||
              seat.userId !== null ||
              inCampaign(seat.campaignId).some((other) => other.userId === userId)
            ) {
              return REFUSED;
            }
            seat.userId = userId;
            campaigns.addPlayer(seat.campaignId, userId);
            invite.used = true;
            return { ok: true, value: seat.campaignId };
          }),

        assignCharacter: (seatId, characterId) =>
          call('assignCharacter', () => {
            const seat = seats.get(seatId);
            if (!seat || !gmOf(seat.campaignId)) return NOT_ALLOWED;
            return cast(seat, seat.controller === 'ai' ? userId : seat.userId, characterId);
          }),

        pickCharacter: (seatId, characterId) =>
          call('pickCharacter', () => {
            const seat = seats.get(seatId);
            if (seat?.controller !== 'player' || seat.userId !== userId) {
              return NOT_ALLOWED;
            }
            const before = seat.cast;
            seat.cast = before.filter((one) => !one.principal || one.characterId === characterId);
            const result = cast(seat, userId, characterId);
            if (!result.ok) {
              seat.cast = before;
              return result;
            }
            for (const one of seat.cast) one.principal = one.characterId === characterId;
            return result;
          }),

        unassignCharacter: (seatId, characterId) =>
          call('unassignCharacter', () => {
            const seat = seats.get(seatId);
            if (!seat || !gmOf(seat.campaignId)) return NOT_ALLOWED;
            const gone = seat.cast.find((one) => one.characterId === characterId);
            seat.cast = seat.cast.filter((one) => one !== gone);
            if (gone?.principal && seat.cast[0]) seat.cast[0].principal = true;
            return NOTHING;
          }),

        setPrincipal: (seatId, characterId) =>
          call('setPrincipal', () => {
            const seat = seats.get(seatId);
            if (!seat || !gmOf(seat.campaignId)) return NOT_ALLOWED;
            if (!seat.cast.some((one) => one.characterId === characterId)) return INVALID;
            for (const one of seat.cast) one.principal = one.characterId === characterId;
            return NOTHING;
          }),

        healArrival: (seatId, characterId, hitPoints) =>
          call('healArrival', () => {
            const seat = seats.get(seatId);
            if (!seat || !gmOf(seat.campaignId)) return NOT_ALLOWED;
            const fallen = castOf(seat, true).some((one) => one.id === characterId && one.fallen);
            if (!fallen || hitPoints < 1) return INVALID;
            characters.setHitPoints(characterId, hitPoints);
            return NOTHING;
          }),

        listCastable: (campaignId) =>
          call('listCastable', () => {
            if (!gmOf(campaignId)) return NOT_ALLOWED;
            const profile = campaigns.profileOf(campaignId);
            const castable: Castable[] = [];
            for (const seat of inCampaign(campaignId)) {
              const player = seat.controller === 'ai' ? userId : seat.userId;
              if (player === null) continue;
              for (const characterId of characters.idsOf(player)) {
                if (characters.profileOf(characterId) === profile) {
                  castable.push({
                    seatId: seat.id,
                    characterId,
                    name: nameOfCharacter(characterId),
                  });
                }
              }
            }
            return { ok: true, value: castable };
          }),

        takeSeat: (seatId) =>
          call('takeSeat', () => {
            const seat = seats.get(seatId);
            if (!seat || !gmOf(seat.campaignId)) return NOT_ALLOWED;
            if (
              seat.controller !== 'player' ||
              seat.userId !== null ||
              inCampaign(seat.campaignId).some((other) => other.userId === userId)
            ) {
              return INVALID;
            }
            seat.userId = userId;
            dropOpenInvites(seatId);
            return NOTHING;
          }),

        leaveSeat: (seatId) =>
          call('leaveSeat', () => {
            const seat = seats.get(seatId);
            if (!seat || seat.userId !== userId) return NOT_ALLOWED;
            free(seat);
            return NOTHING;
          }),

        releaseSeat: (seatId) =>
          call('releaseSeat', () => {
            const seat = seats.get(seatId);
            if (!seat || !gmOf(seat.campaignId)) return NOT_ALLOWED;
            if (seat.controller !== 'player') return INVALID;
            dropOpenInvites(seatId);
            free(seat);
            return NOTHING;
          }),

        exportMine: () =>
          call('exportMine', () => {
            const mine: ExportedSeat[] = [...seats.values()]
              .filter((seat) => seat.userId === userId)
              .sort((a, b) => a.campaignId.localeCompare(b.campaignId) || a.position - b.position)
              .map((seat) => ({
                campaignId: seat.campaignId,
                controller: seat.controller,
                position: seat.position,
                characters: castOf(seat).map(({ id, principal }) => ({ id, principal })),
              }));
            return { ok: true, value: mine };
          }),
      };
    },
  };
}

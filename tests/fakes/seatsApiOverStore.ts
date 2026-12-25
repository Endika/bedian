import type { SeatError, SeatResult } from '../../src/application/campaign/CampaignSeats';
import type { SupabaseSeatsApi } from '../../src/infrastructure/supabase/supabaseSeats';
import type { FakeSeatStore } from './fakeSeats';

const CODES: Record<SeatError, string> = {
  forbidden: '42501',
  invalid: '22023',
  too_many: '54000',
  invalid_invitation: '22023',
  own_campaign: 'BD001',
  network: '',
  unknown: 'XX000',
};

const unreachable = { message: 'TypeError: Failed to fetch', code: '' };

/** What the functions of the database answer, built from the answers of the in-memory store, so the adapter can be held to the same contract. */
export function seatsApiOverStore(store: FakeSeatStore, userId: string): SupabaseSeatsApi {
  const seats = store.as(userId);
  const reply = <T>(result: SeatResult<T>, data: unknown) =>
    result.ok
      ? { data, error: null }
      : {
          data: null,
          error: result.error === 'network' ? unreachable : { code: CODES[result.error] },
        };

  const rpc = async (fn: string, args: Record<string, string | number | null> = {}) => {
    switch (fn) {
      case 'list_seats': {
        const listed = await seats.list(args.p_campaign as string);
        return reply(
          listed,
          listed.ok &&
            listed.value.map((seat) => ({
              id: seat.id,
              controller: seat.controller,
              position: seat.position,
              user_id: seat.userId,
              display_name: seat.displayName,
              characters: seat.characters,
              is_me: seat.isMe,
            })),
        );
      }
      case 'export_seats': {
        const mine = await seats.exportMine();
        return reply(
          mine,
          mine.ok &&
            mine.value.map((seat) => ({
              campaign_id: seat.campaignId,
              controller: seat.controller,
              position: seat.position,
              characters: seat.characters,
            })),
        );
      }
      case 'add_seat': {
        const added = await seats.addSeat(args.p_campaign as string, args.p_controller as 'player');
        return reply(added, added.ok && added.value);
      }
      case 'create_invite': {
        const made = await seats.createInvite(args.p_seat as string);
        return reply(made, made.ok && made.value);
      }
      case 'accept_invite': {
        const accepted = await seats.acceptInvite(args.p_token as string);
        return reply(accepted, accepted.ok && accepted.value);
      }
      case 'list_castable_characters': {
        const castable = await seats.listCastable(args.p_campaign as string);
        return reply(
          castable,
          castable.ok &&
            castable.value.map((one) => ({
              seat_id: one.seatId,
              character_id: one.characterId,
              character_name: one.name,
            })),
        );
      }
      case 'assign_seat_character':
        return reply(
          await seats.assignCharacter(args.p_seat as string, args.p_character as string),
          {},
        );
      case 'pick_seat_character':
        return reply(
          await seats.pickCharacter(args.p_seat as string, args.p_character as string),
          {},
        );
      case 'unassign_seat_character':
        return reply(
          await seats.unassignCharacter(args.p_seat as string, args.p_character as string),
          {},
        );
      case 'set_principal_character':
        return reply(
          await seats.setPrincipal(args.p_seat as string, args.p_character as string),
          {},
        );
      case 'heal_seat_character':
        return reply(
          await seats.healArrival(
            args.p_seat as string,
            args.p_character as string,
            args.p_hit_points as number,
          ),
          {},
        );
      case 'remove_seat':
        return reply(await seats.removeSeat(args.p_seat as string), {});
      case 'leave_seat':
        return reply(await seats.leaveSeat(args.p_seat as string), {});
      case 'take_seat':
        return reply(await seats.takeSeat(args.p_seat as string), {});
      case 'release_seat':
        return reply(await seats.releaseSeat(args.p_seat as string), {});
      default:
        throw new Error(`unknown function ${fn}`);
    }
  };
  return { rpc: rpc as unknown as SupabaseSeatsApi['rpc'] };
}

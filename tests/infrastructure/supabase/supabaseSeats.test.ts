import { describe, expect, test } from 'vitest';
import { createSupabaseSeats } from '../../../src/infrastructure/supabase/supabaseSeats';
import { createFakeSeatsApi } from '../../fakes/fakeSupabaseApis';

const ID = '11111111-1111-4111-8111-111111111111';
const CAMPAIGN = '22222222-2222-4222-8222-222222222222';
const failed = (error: string) => ({ ok: false, error });

const row = (overrides = {}) => ({
  id: ID,
  controller: 'player' as const,
  position: 1,
  user_id: 'u1',
  display_name: 'Ben',
  characters: [{ id: 'c1', name: 'Aldara', principal: true }],
  is_me: true,
  ...overrides,
});

describe('list', () => {
  test('asks for the seats of the campaign and maps them in the order given', async () => {
    const api = createFakeSeatsApi({
      seats: [
        row(),
        row({
          id: 's2',
          controller: 'ai',
          position: 2,
          user_id: null,
          display_name: null,
          characters: [],
          is_me: false,
        }),
      ],
    });
    expect(await createSupabaseSeats(api).list(CAMPAIGN)).toStrictEqual({
      ok: true,
      value: [
        {
          id: ID,
          controller: 'player',
          position: 1,
          userId: 'u1',
          displayName: 'Ben',
          characters: [{ id: 'c1', name: 'Aldara', principal: true }],
          isMe: true,
        },
        {
          id: 's2',
          controller: 'ai',
          position: 2,
          userId: null,
          displayName: null,
          characters: [],
          isMe: false,
        },
      ],
    });
    expect(api.calls).toStrictEqual([{ fn: 'list_seats', args: { p_campaign: CAMPAIGN } }]);
  });

  test('a character with no name on its sheet is called unnamed', async () => {
    const api = createFakeSeatsApi({
      seats: [row({ characters: [{ id: 'c1', name: null, principal: false }] })],
    });
    const listed = await createSupabaseSeats(api).list(CAMPAIGN);
    expect(listed.ok && listed.value[0]?.characters).toStrictEqual([
      { id: 'c1', name: 'Sin nombre', principal: false },
    ]);
  });

  test('an empty list is a table without seats', async () => {
    expect(
      await createSupabaseSeats(createFakeSeatsApi({ seats: [] })).list(CAMPAIGN),
    ).toStrictEqual({ ok: true, value: [] });
  });

  test.each([
    ['an id that is not text', { id: 1 }],
    ['a controller that is neither', { controller: 'dm' }],
    ['a position that is not a whole number', { position: 1.5 }],
    ['a position of zero', { position: 0 }],
    ['a position that is not a number', { position: '1' }],
    ['a user that is not text', { user_id: 1 }],
    ['a display name that is not text', { display_name: 1 }],
    ['characters that are not a list', { characters: null }],
    ['a character that is not an object', { characters: ['c1'] }],
    ['a character that is null', { characters: [null] }],
    ['a character without an id', { characters: [{ name: 'A', principal: true }] }],
    ['a character name that is not text', { characters: [{ id: 'c', name: 1, principal: true }] }],
    [
      'a principal flag that is not a boolean',
      { characters: [{ id: 'c', name: 'A', principal: 1 }] },
    ],
    ['an is_me that is not a boolean', { is_me: 'yes' }],
  ])('a row with %s is unknown, whatever the other rows are', async (_name, bad) => {
    const api = createFakeSeatsApi({ seats: [row(), row(bad as object)] });
    expect(await createSupabaseSeats(api).list(CAMPAIGN)).toStrictEqual(failed('unknown'));
  });

  test('an answer without rows is unknown', async () => {
    expect(await createSupabaseSeats(createFakeSeatsApi()).list(CAMPAIGN)).toStrictEqual(
      failed('unknown'),
    );
  });

  test('a refusal of the database says why, and wins over data that came with it', async () => {
    const api = createFakeSeatsApi({ seats: [row()], rpcError: { code: '42501' } });
    expect(await createSupabaseSeats(api).list(CAMPAIGN)).toStrictEqual(failed('forbidden'));
  });

  test('a network failure, thrown or returned, is a network error', async () => {
    const thrown = createFakeSeatsApi({ rpcThrows: new TypeError('Failed to fetch') });
    expect(await createSupabaseSeats(thrown).list(CAMPAIGN)).toStrictEqual(failed('network'));
    const returned = createFakeSeatsApi({ rpcError: { message: 'TypeError: x', code: '' } });
    expect(await createSupabaseSeats(returned).list(CAMPAIGN)).toStrictEqual(failed('network'));
  });
});

describe('addSeat, createInvite and acceptInvite', () => {
  test('send their arguments and give the text that comes back', async () => {
    const api = createFakeSeatsApi({ text: 'answer' });
    const seats = createSupabaseSeats(api);
    expect(await seats.addSeat(CAMPAIGN, 'ai')).toStrictEqual({ ok: true, value: 'answer' });
    expect(await seats.createInvite(ID)).toStrictEqual({ ok: true, value: 'answer' });
    expect(await seats.acceptInvite('tok')).toStrictEqual({ ok: true, value: 'answer' });
    expect(api.calls).toStrictEqual([
      { fn: 'add_seat', args: { p_campaign: CAMPAIGN, p_controller: 'ai' } },
      { fn: 'create_invite', args: { p_seat: ID } },
      { fn: 'accept_invite', args: { p_token: 'tok' } },
    ]);
  });

  test('an answer that is not text, or is empty, is unknown', async () => {
    for (const text of [null, '']) {
      const seats = createSupabaseSeats(createFakeSeatsApi({ text }));
      expect(await seats.addSeat(CAMPAIGN, 'ai')).toStrictEqual(failed('unknown'));
      expect(await seats.createInvite(ID)).toStrictEqual(failed('unknown'));
      expect(await seats.acceptInvite('tok')).toStrictEqual(failed('unknown'));
    }
  });

  test('the same refusal means a bad seat when inviting and a bad invitation when accepting', async () => {
    for (const code of ['22023', '23514']) {
      const seats = createSupabaseSeats(createFakeSeatsApi({ rpcError: { code } }));
      expect(await seats.addSeat(CAMPAIGN, 'ai')).toStrictEqual(failed('invalid'));
      expect(await seats.createInvite(ID)).toStrictEqual(failed('invalid'));
      expect(await seats.acceptInvite('tok')).toStrictEqual(failed('invalid_invitation'));
    }
  });

  test('the gm opening an invitation to their own table is told, whatever else is refused', async () => {
    const seats = createSupabaseSeats(createFakeSeatsApi({ rpcError: { code: 'BD001' } }));
    expect(await seats.acceptInvite('tok')).toStrictEqual(failed('own_campaign'));
    expect(await seats.createInvite(ID)).toStrictEqual(failed('unknown'));
  });

  test('the ninth seat and a missing session are told apart', async () => {
    const full = createSupabaseSeats(createFakeSeatsApi({ rpcError: { code: '54000' } }));
    expect(await full.addSeat(CAMPAIGN, 'player')).toStrictEqual(failed('too_many'));
    const out = createSupabaseSeats(createFakeSeatsApi({ rpcError: { code: '42501' } }));
    expect(await out.acceptInvite('tok')).toStrictEqual(failed('forbidden'));
  });

  test('a thrown failure is mapped, not thrown', async () => {
    const seats = createSupabaseSeats(createFakeSeatsApi({ rpcThrows: new TypeError('x') }));
    expect(await seats.addSeat(CAMPAIGN, 'ai')).toStrictEqual(failed('network'));
    expect(await seats.acceptInvite('t')).toStrictEqual(failed('network'));
  });
});

describe('the calls that answer with nothing', () => {
  test('send the seat and say it worked', async () => {
    const api = createFakeSeatsApi();
    const seats = createSupabaseSeats(api);
    const done = { ok: true, value: null };
    expect(await seats.removeSeat(ID)).toStrictEqual(done);
    expect(await seats.takeSeat(ID)).toStrictEqual(done);
    expect(await seats.leaveSeat(ID)).toStrictEqual(done);
    expect(await seats.releaseSeat(ID)).toStrictEqual(done);
    expect(await seats.assignCharacter(ID, 'c1')).toStrictEqual(done);
    expect(await seats.pickCharacter(ID, 'c1')).toStrictEqual(done);
    expect(await seats.unassignCharacter(ID, 'c1')).toStrictEqual(done);
    expect(await seats.setPrincipal(ID, 'c1')).toStrictEqual(done);
    expect(api.calls).toStrictEqual([
      { fn: 'remove_seat', args: { p_seat: ID } },
      { fn: 'take_seat', args: { p_seat: ID } },
      { fn: 'leave_seat', args: { p_seat: ID } },
      { fn: 'release_seat', args: { p_seat: ID } },
      { fn: 'assign_seat_character', args: { p_seat: ID, p_character: 'c1' } },
      { fn: 'pick_seat_character', args: { p_seat: ID, p_character: 'c1' } },
      { fn: 'unassign_seat_character', args: { p_seat: ID, p_character: 'c1' } },
      { fn: 'set_principal_character', args: { p_seat: ID, p_character: 'c1' } },
    ]);
  });

  test('say why they did not', async () => {
    const seats = createSupabaseSeats(createFakeSeatsApi({ rpcError: { code: '42501' } }));
    expect(await seats.removeSeat(ID)).toStrictEqual(failed('forbidden'));
    expect(await seats.takeSeat(ID)).toStrictEqual(failed('forbidden'));
    expect(await seats.leaveSeat(ID)).toStrictEqual(failed('forbidden'));
    expect(await seats.releaseSeat(ID)).toStrictEqual(failed('forbidden'));
    expect(await seats.assignCharacter(ID, 'c1')).toStrictEqual(failed('forbidden'));
    expect(await seats.pickCharacter(ID, 'c1')).toStrictEqual(failed('forbidden'));
    expect(await seats.unassignCharacter(ID, 'c1')).toStrictEqual(failed('forbidden'));
    expect(await seats.setPrincipal(ID, 'c1')).toStrictEqual(failed('forbidden'));
    const thrown = createSupabaseSeats(createFakeSeatsApi({ rpcThrows: new TypeError('x') }));
    expect(await thrown.leaveSeat(ID)).toStrictEqual(failed('network'));
  });
});

describe('exportMine', () => {
  const exported = (overrides = {}) => ({
    campaign_id: CAMPAIGN,
    controller: 'player' as const,
    position: 2,
    characters: [],
    ...overrides,
  });

  test('maps the seats of the person', async () => {
    const api = createFakeSeatsApi({
      exported: [exported(), exported({ characters: [{ id: 'c1', principal: true }] })],
    });
    expect(await createSupabaseSeats(api).exportMine()).toStrictEqual({
      ok: true,
      value: [
        { campaignId: CAMPAIGN, controller: 'player', position: 2, characters: [] },
        {
          campaignId: CAMPAIGN,
          controller: 'player',
          position: 2,
          characters: [{ id: 'c1', principal: true }],
        },
      ],
    });
    expect(api.calls).toStrictEqual([{ fn: 'export_seats', args: undefined }]);
  });

  test.each([
    ['a campaign that is not text', { campaign_id: 1 }],
    ['a controller that is neither', { controller: 'x' }],
    ['a position that is not valid', { position: 0 }],
    ['characters that are not a list', { characters: {} }],
    ['a character with an id that is not text', { characters: [{ id: 1, principal: true }] }],
    ['a character with no principal flag', { characters: [{ id: 'c1' }] }],
  ])('a row with %s is unknown', async (_name, bad) => {
    const api = createFakeSeatsApi({ exported: [exported(), exported(bad as object)] });
    expect(await createSupabaseSeats(api).exportMine()).toStrictEqual(failed('unknown'));
  });

  test('an answer without rows, or an error, is a failure', async () => {
    expect(await createSupabaseSeats(createFakeSeatsApi()).exportMine()).toStrictEqual(
      failed('unknown'),
    );
    const api = createFakeSeatsApi({ exported: [], rpcError: { code: '42501' } });
    expect(await createSupabaseSeats(api).exportMine()).toStrictEqual(failed('forbidden'));
  });
});

describe('listCastable', () => {
  const candidate = (overrides = {}) => ({
    seat_id: 's1',
    character_id: 'c1',
    character_name: 'Aldara',
    ...overrides,
  });

  test('asks for the candidates of the campaign and maps them', async () => {
    const api = createFakeSeatsApi({
      castable: [candidate(), candidate({ character_id: 'c2', character_name: null })],
    });
    expect(await createSupabaseSeats(api).listCastable(CAMPAIGN)).toStrictEqual({
      ok: true,
      value: [
        { seatId: 's1', characterId: 'c1', name: 'Aldara' },
        { seatId: 's1', characterId: 'c2', name: 'Sin nombre' },
      ],
    });
    expect(api.calls).toStrictEqual([
      { fn: 'list_castable_characters', args: { p_campaign: CAMPAIGN } },
    ]);
  });

  test.each([
    ['a seat that is not text', { seat_id: 1 }],
    ['a character that is not text', { character_id: 1 }],
    ['a name that is not text', { character_name: 1 }],
  ])('a row with %s is unknown', async (_name, bad) => {
    const api = createFakeSeatsApi({ castable: [candidate(), candidate(bad as object)] });
    expect(await createSupabaseSeats(api).listCastable(CAMPAIGN)).toStrictEqual(failed('unknown'));
  });

  test('an answer without rows, or an error, is a failure', async () => {
    expect(await createSupabaseSeats(createFakeSeatsApi()).listCastable(CAMPAIGN)).toStrictEqual(
      failed('unknown'),
    );
    const api = createFakeSeatsApi({ castable: [], rpcError: { code: '42501' } });
    expect(await createSupabaseSeats(api).listCastable(CAMPAIGN)).toStrictEqual(
      failed('forbidden'),
    );
  });
});

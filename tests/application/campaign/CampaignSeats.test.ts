import { describe, expect, test } from 'vitest';
import { createFakeCampaignStore } from '../../fakes/fakeCampaigns';
import { createFakeCharacterStore } from '../../fakes/fakeCharacters';
import { createFakeSeatStore } from '../../fakes/fakeSeats';
import { makeSeatFixture } from '../../fakes/seatFixture';
import { describeCampaignSeats } from './CampaignSeats.contract';

describeCampaignSeats('the in-memory fake', () => makeSeatFixture());
describeCampaignSeats('the Supabase adapter over the fake store', () => makeSeatFixture('adapter'));

describe('the fake store', () => {
  test('answers every call with the error it was given and records the calls', async () => {
    const campaigns = createFakeCampaignStore();
    const store = createFakeSeatStore({
      campaigns,
      characters: createFakeCharacterStore(),
      failWith: 'network',
    });
    const ana = store.as('ana');
    const failed = { ok: false, error: 'network' };
    expect(await ana.list('c')).toStrictEqual(failed);
    expect(await ana.addSeat('c', 'player')).toStrictEqual(failed);
    expect(await ana.removeSeat('s')).toStrictEqual(failed);
    expect(await ana.createInvite('s')).toStrictEqual(failed);
    expect(await ana.acceptInvite('t')).toStrictEqual(failed);
    expect(await ana.assignCharacter('s', 'c')).toStrictEqual(failed);
    expect(await ana.unassignCharacter('s', 'c')).toStrictEqual(failed);
    expect(await ana.setPrincipal('s', 'c')).toStrictEqual(failed);
    expect(await ana.listCastable('c')).toStrictEqual(failed);
    expect(await ana.takeSeat('s')).toStrictEqual(failed);
    expect(await ana.leaveSeat('s')).toStrictEqual(failed);
    expect(await ana.releaseSeat('s')).toStrictEqual(failed);
    expect(await ana.exportMine()).toStrictEqual(failed);
    expect(store.calls).toHaveLength(13);
  });

  test('uses the real clock when none is given and the names it was given', async () => {
    const campaigns = createFakeCampaignStore();
    const id = campaigns.seedCampaign('ana', 'La mina');
    const store = createFakeSeatStore({
      campaigns,
      characters: createFakeCharacterStore(),
      names: { ben: 'Ben el Bardo' },
    });
    const seat = await store.as('ana').addSeat(id, 'player');
    if (!seat.ok) throw new Error('no seat');
    const token = await store.as('ana').createInvite(seat.value);
    if (!token.ok) throw new Error('no token');
    await store.as('ben').acceptInvite(token.value);
    const listed = await store.as('ana').list(id);
    expect(listed.ok && listed.value[0]?.displayName).toBe('Ben el Bardo');
    expect(store.rows(id).map((row) => row.userId)).toStrictEqual(['ben']);
  });
});

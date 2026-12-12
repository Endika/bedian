import { describe, expect, test } from 'vitest';
import { createFakeDiceStore } from '../../fakes/fakeDice';
import { sequenceRng } from '../../fakes/sequenceRng';
import { describeDiceGateway } from './DiceGateway.contract';

const CAMPAIGN = 'a0000000-0000-4000-8000-000000000001';
const request = (n: number) => ({
  campaignId: CAMPAIGN,
  spec: '1d20',
  purpose: '',
  requestKey: `b0000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
  visibility: 'public' as const,
});

describeDiceGateway('the in-memory fake', () => {
  const store = createFakeDiceStore();
  return {
    as: store.as,
    join: (campaign, user, role) => store.rolls.addMember(campaign, user, role),
    allowPhysical: (campaign, allowed) => store.rolls.setPhysicalDice(campaign, allowed),
  };
});

describe('the in-memory fake', () => {
  test('rolls with the generator it is given and counts only what it has made', async () => {
    const store = createFakeDiceStore({ rng: sequenceRng([17, 42]) });
    store.rolls.addMember(CAMPAIGN, 'ana');
    const reply = await store.as('ana').roll(request(1));
    expect(reply.ok && [reply.value.result?.total, reply.value.animSeed]).toStrictEqual([17, 42]);
  });

  test('turns the limits of the store into errors of the gateway', async () => {
    const store = createFakeDiceStore({ perMinute: 1, perCampaign: 1 });
    store.rolls.addMember(CAMPAIGN, 'ana');
    const ana = store.as('ana');
    expect((await ana.roll(request(1))).ok).toBe(true);
    expect(await ana.roll(request(2))).toStrictEqual({ ok: false, error: 'rate_limited' });
    store.rolls.nextMinute();
    expect(await ana.roll(request(3))).toStrictEqual({ ok: false, error: 'campaign_full' });
  });

  test('says unknown when the store could not keep the roll', async () => {
    const store = createFakeDiceStore();
    store.rolls.addMember(CAMPAIGN, 'ana');
    store.rolls.insert = async () => ({ ok: false, error: 'unavailable' });
    expect(await store.as('ana').roll(request(1))).toStrictEqual({ ok: false, error: 'unknown' });
  });

  test('says unknown when a stored row is not one the client can read', async () => {
    const store = createFakeDiceStore();
    store.rolls.addMember(CAMPAIGN, 'ana');
    const insert = store.rolls.insert;
    store.rolls.insert = async (roll) => {
      const saved = await insert(roll);
      return saved.ok ? { ok: true, roll: { ...saved.roll, total: 999 } } : saved;
    };
    expect(await store.as('ana').roll(request(1))).toStrictEqual({ ok: false, error: 'unknown' });
  });
});

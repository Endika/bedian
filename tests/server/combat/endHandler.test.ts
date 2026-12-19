import { describe, expect, test } from 'vitest';
import { ANA, ARIA, CAMPAIGN, GM, GOB1, KEY, ORC, world } from './world';

const ended = (campaignId = CAMPAIGN) => ({ campaignId });

async function running() {
  const w = world({ naturals: [20, 15, 5] });
  await w.start(GM, { campaignId: CAMPAIGN, requestKey: KEY, tokenIds: [ARIA, GOB1, ORC] });
  return w;
}

describe('ending a combat', () => {
  test('refuses what is not a request, a stranger and a player', async () => {
    const w = await running();
    expect(await w.end(GM, {})).toStrictEqual({ ok: false, error: 'invalid_request' });
    expect(await w.end('stranger', ended())).toStrictEqual({
      ok: false,
      error: 'campaign_not_found',
    });
    expect(await w.end(ANA, ended())).toStrictEqual({ ok: false, error: 'forbidden' });
    expect(w.combats.combat).not.toBeNull();
  });

  test('is the game master’s, who says so in the record', async () => {
    const w = await running();
    const before = w.combats.events.length;
    w.combats.combat = { ...(w.combats.combat as NonNullable<typeof w.combats.combat>), round: 3 };
    expect(await w.end(GM, ended())).toStrictEqual({ ok: true, ended: true });
    expect(w.combats.combat).toBeNull();
    expect(w.combats.events.slice(before)).toStrictEqual([
      {
        actor: { kind: 'person', userId: GM },
        kind: 'combat',
        visibility: 'all',
        body: {
          combat_id: w.combats.events[0]?.body.combat_id,
          step: 'end',
          round: 3,
          reason: 'gm',
        },
      },
    ]);
  });

  test('is not an error when there is none, and writes nothing', async () => {
    const w = world();
    expect(await w.end(GM, ended())).toStrictEqual({ ok: true, ended: false });
    expect(w.combats.events).toHaveLength(0);
  });

  test('says nothing ended when another request ended it first', async () => {
    const w = await running();
    w.combats.finish = async () => false;
    expect(await w.end(GM, ended())).toStrictEqual({ ok: true, ended: false });
  });
});

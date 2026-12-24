import { describe, expect, test } from 'vitest';
import { createMessageHandler } from '../../../src/server/gamelog/messageHandler';
import { createFakeGameLog } from '../../fakes/fakeGameLog';

const CAMPAIGN = 'a0000000-0000-4000-8000-000000000001';
const KEY = 'b0000000-0000-4000-8000-000000000001';
const TOKEN = 'c0000000-0000-4000-8000-000000000001';
const body = { campaignId: CAMPAIGN, requestKey: KEY, style: 'action', text: 'Abro la puerta' };

function setup() {
  const log = createFakeGameLog();
  log.seat(CAMPAIGN, 'ana');
  const resumed: { campaignId: string; before: number }[] = [];
  const handle = createMessageHandler({
    sessions: {
      resume: async (campaignId) => {
        resumed.push({ campaignId, before: log.store.rows.length });
      },
    },
    store: log.store,
    membership: {
      roleOf: async (_campaign, user) => (user === 'ana' ? 'player' : null),
    },
  });
  return { log, handle, resumed };
}

describe('a message', () => {
  test('is stored for the whole table, written by the person of the token', async () => {
    const { log, handle } = setup();
    const reply = await handle('ana', body);
    expect(reply.ok && reply.event.seq).toBe(1);
    expect(log.store.rows).toHaveLength(1);
    expect(log.store.rows[0]).toMatchObject({
      campaign_id: CAMPAIGN,
      actor_kind: 'person',
      actor_user_id: 'ana',
      kind: 'message',
      visibility: 'all',
      audience: null,
      key: KEY,
      body: { style: 'action', text: 'Abro la puerta' },
    });
  });

  test.each(['action'])('keeps the token that speaks in a %s', async (style) => {
    const { log, handle } = setup();
    await handle('ana', { ...body, style, tokenId: TOKEN });
    expect(log.store.rows[0]?.body).toStrictEqual({
      style,
      text: 'Abro la puerta',
      token_id: TOKEN,
    });
  });

  test('drops the token of an out of character comment', async () => {
    const { log, handle } = setup();
    await handle('ana', { ...body, style: 'ooc', tokenId: TOKEN });
    expect(log.store.rows[0]?.body).toStrictEqual({ style: 'ooc', text: 'Abro la puerta' });
  });

  test('takes the adventure up again before it is written, unless it is out of character', async () => {
    const { handle, resumed } = setup();
    await handle('ana', { ...body, style: 'ooc' });
    expect(resumed).toStrictEqual([]);
    await handle('ana', { ...body, requestKey: TOKEN });
    expect(resumed).toStrictEqual([{ campaignId: CAMPAIGN, before: 1 }]);
  });

  test('is refused when the body is not a message', async () => {
    const { log, handle } = setup();
    expect(await handle('ana', { ...body, text: '' })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    expect(log.store.rows).toHaveLength(0);
  });

  test('is refused to someone outside the table, and nothing is written', async () => {
    const { log, handle } = setup();
    expect(await handle('eva', body)).toStrictEqual({ ok: false, error: 'not_member' });
    expect(log.store.rows).toHaveLength(0);
  });

  test('is never for anyone but everyone, whatever the request says', async () => {
    const { log, handle } = setup();
    await handle('ana', { ...body, visibility: 'gm', actor: 'ai_gm' });
    expect(log.store.rows[0]).toMatchObject({ visibility: 'all', actor_kind: 'person' });
  });
});

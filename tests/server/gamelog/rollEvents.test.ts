import { afterEach, describe, expect, test, vi } from 'vitest';
import type { RollRow } from '../../../src/server/dice/ports';
import { createRollEvents, WRITE_TIMEOUT_MS } from '../../../src/server/gamelog/rollEvents';
import { createFakeGameLog } from '../../fakes/fakeGameLog';

const base: RollRow = {
  id: '10000000-0000-4000-8000-000000000001',
  campaign_id: 'a0000000-0000-4000-8000-000000000001',
  actor_id: 'ana',
  actor_token_id: null,
  spec: '1d20',
  purpose: 'Sigilo',
  outcome: null,
  total: null,
  success: null,
  anim_seed: 1,
  visibility: 'self',
  commitment: 'a'.repeat(64),
  salt: null,
  source: 'server',
  request_key: 'b0000000-0000-4000-8000-000000000001',
  created_at: '2027-01-01T00:00:00Z',
};

describe('a roll in the record', () => {
  test('shows only that a sealed roll exists, for everyone, under the key of the roll', async () => {
    const log = createFakeGameLog();
    await createRollEvents(log.store).rolled(base);
    expect(log.store.rows[0]).toMatchObject({
      actor_kind: 'person',
      actor_user_id: 'ana',
      kind: 'roll',
      visibility: 'all',
      audience: null,
      key: base.request_key,
      body: { roll_id: base.id, spec: '1d20', purpose: 'Sigilo', sealed: true, hidden: 'self' },
    });
  });

  test('shows the result of an open roll', async () => {
    const log = createFakeGameLog();
    await createRollEvents(log.store).rolled({
      ...base,
      total: 17,
      success: true,
      outcome: {} as never,
    });
    expect(log.store.rows[0]?.body).toStrictEqual({
      roll_id: base.id,
      spec: '1d20',
      purpose: 'Sigilo',
      sealed: false,
      total: 17,
      success: true,
    });
  });

  test('writes a reveal by the gm, once, with the result', async () => {
    const log = createFakeGameLog();
    const events = createRollEvents(log.store);
    const revealed = { ...base, total: 9, success: null };
    await events.revealed(revealed, 'gema');
    await events.revealed(revealed, 'gema');
    expect(log.store.rows).toHaveLength(1);
    expect(log.store.rows[0]).toMatchObject({
      actor_user_id: 'gema',
      kind: 'roll_revealed',
      visibility: 'all',
      key: null,
      body: { roll_id: base.id, total: 9, success: null },
    });
  });

  describe('with a fixed actor', () => {
    const actor = { kind: 'ai_gm' } as const;

    test('writes the roll and its reveal as that actor, not as the person', async () => {
      const log = createFakeGameLog();
      const events = createRollEvents(log.store, actor);
      await events.rolled({ ...base, total: 9, success: null, visibility: 'public' });
      await events.revealed({ ...base, total: 9, success: null }, 'gema');
      expect(log.store.rows).toHaveLength(2);
      expect(log.store.rows.map((row) => row.actor_kind)).toStrictEqual(['ai_gm', 'ai_gm']);
      expect(log.store.rows.map((row) => row.actor_user_id)).toStrictEqual([null, null]);
    });

    test('still writes the same lines otherwise', async () => {
      const log = createFakeGameLog();
      await createRollEvents(log.store, actor).rolled(base);
      expect(log.store.rows[0]).toMatchObject({
        kind: 'roll',
        visibility: 'all',
        key: base.request_key,
        body: { roll_id: base.id, sealed: true },
      });
    });
  });

  test('writes no reveal for a roll that still has no result', async () => {
    const log = createFakeGameLog();
    await createRollEvents(log.store).revealed(base, 'gema');
    expect(log.store.rows).toHaveLength(0);
  });

  test('says a roll hidden from the gms of the table is for the gm when it is a gm roll', async () => {
    const log = createFakeGameLog();
    await createRollEvents(log.store).rolled({ ...base, visibility: 'gm' });
    expect(log.store.rows[0]?.body).toMatchObject({ sealed: true, hidden: 'gm' });
  });

  describe('when the record is slow', () => {
    afterEach(() => vi.useRealTimers());

    test('does not hold the roll back for more than two seconds', async () => {
      vi.useFakeTimers();
      const events = createRollEvents({ append: () => new Promise(() => {}) });
      let done = false;
      const pending = events.rolled(base).then(() => {
        done = true;
      });
      await vi.advanceTimersByTimeAsync(WRITE_TIMEOUT_MS - 1);
      expect(done).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      await pending;
      expect(done).toBe(true);
    });

    test('leaves no timer behind when the record answers in time', async () => {
      vi.useFakeTimers();
      const log = createFakeGameLog();
      await createRollEvents(log.store).rolled(base);
      expect(vi.getTimerCount()).toBe(0);
    });
  });

  test('never fails the roll when the record cannot be written', async () => {
    const events = createRollEvents({
      append: async () => {
        throw new Error('down');
      },
    });
    await expect(events.rolled(base)).resolves.toBeUndefined();
    await expect(events.revealed({ ...base, total: 1 }, 'gema')).resolves.toBeUndefined();
  });
});

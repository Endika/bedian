import { describe, expect, test } from 'vitest';
import { createSignUrlsHandler } from '../../../src/server/assets/signUrlsHandler';
import { createFakeAssetStore, createFakeObjectStorage } from '../../fakes/fakeAssets';

const A = 'a0000000-0000-4000-8000-000000000001';
const B = 'a0000000-0000-4000-8000-000000000002';

function setup(now: string) {
  const store = createFakeAssetStore();
  const storage = createFakeObjectStorage();
  const clock = { at: new Date(now) };
  const handle = createSignUrlsHandler({ store, storage, now: () => clock.at });
  return { store, storage, handle, clock };
}

describe('signing reads', () => {
  test('signs a GET from the start of the hour for two hours, and says when it ends', async () => {
    const { store, storage, handle } = setup('2026-12-21T10:42:17.123Z');
    store.seed({ id: A, owner_id: 'ana' });
    const reply = await handle('ana', { assetIds: [A] });
    expect(reply).toStrictEqual({
      ok: true,
      urls: { [A]: `https://r2.test/u/ana/${A}.webp?get&at=2026-12-21T10:00:00.000Z&s=7200` },
      expiresAt: '2026-12-21T12:00:00.000Z',
    });
    expect(storage.presigned).toStrictEqual([
      { method: 'GET', key: `u/ana/${A}.webp`, at: '2026-12-21T10:00:00.000Z', seconds: 7200 },
    ]);
  });

  test('the URL is the same during the whole hour and changes with the next', async () => {
    const { store, handle, clock } = setup('2026-12-21T10:00:00.000Z');
    store.seed({ id: A, owner_id: 'ana' });
    const urlAt = async (iso: string) => {
      clock.at = new Date(iso);
      const reply = await handle('ana', { assetIds: [A] });
      return reply.ok && reply.urls[A];
    };
    const first = await urlAt('2026-12-21T10:00:00.000Z');
    expect(await urlAt('2026-12-21T10:59:59.999Z')).toBe(first);
    expect(await urlAt('2026-12-21T11:00:00.000Z')).not.toBe(first);
  });

  test('at every moment of the hour the URL has at least an hour left', async () => {
    const { store, handle, clock } = setup('2026-12-21T10:59:59.999Z');
    store.seed({ id: A, owner_id: 'ana' });
    const reply = await handle('ana', { assetIds: [A] });
    expect(reply.ok && Date.parse(reply.expiresAt) - clock.at.getTime()).toBeGreaterThan(3_600_000);
  });

  test('only the files the person may see are signed, and the others are not even named', async () => {
    const { store, storage, handle } = setup('2026-12-21T10:00:00.000Z');
    store.seed({ id: A, owner_id: 'ana' });
    store.seed({ id: B, owner_id: 'ben' });
    const reply = await handle('ana', { assetIds: [A, B, 'a0000000-0000-4000-8000-000000000003'] });
    expect(reply.ok && Object.keys(reply.urls)).toStrictEqual([A]);
    expect(storage.presigned).toHaveLength(1);
  });

  test('a file still pending is not signed', async () => {
    const { store, handle } = setup('2026-12-21T10:00:00.000Z');
    store.seed({ id: A, owner_id: 'ana', status: 'pending' });
    expect(await handle('ana', { assetIds: [A] })).toMatchObject({ ok: true, urls: {} });
  });

  test('an id asked twice, in any case, is signed once', async () => {
    const { store, storage, handle } = setup('2026-12-21T10:00:00.000Z');
    store.seed({ id: A, owner_id: 'ana' });
    await handle('ana', { assetIds: [A, A.toUpperCase()] });
    expect(storage.presigned).toHaveLength(1);
  });

  test('a body that is not a list of ids is invalid and signs nothing', async () => {
    const { storage, handle } = setup('2026-12-21T10:00:00.000Z');
    expect(await handle('ana', { assetIds: [] })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    expect(await handle('ana', null)).toStrictEqual({ ok: false, error: 'invalid_request' });
    expect(storage.presigned).toStrictEqual([]);
  });
});

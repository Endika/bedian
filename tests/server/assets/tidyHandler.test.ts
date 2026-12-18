import { describe, expect, test } from 'vitest';
import { createTidyHandler } from '../../../src/server/assets/tidyHandler';
import { createFakeAssetStore, createFakeObjectStorage } from '../../fakes/fakeAssets';

const A = 'a0000000-0000-4000-8000-000000000001';
const B = 'a0000000-0000-4000-8000-000000000002';
const C = 'a0000000-0000-4000-8000-000000000003';

function setup() {
  const store = createFakeAssetStore();
  const storage = createFakeObjectStorage();
  return { store, storage, handle: createTidyHandler({ store, storage }) };
}

describe('forgetting what was just dropped', () => {
  test('forgets a file at once, however recent, the object first and then its row', async () => {
    const { store, storage, handle } = setup();
    const fresh = store.seed({ id: A, owner_id: 'ana', created_at: '2026-12-21T10:00:00.000Z' });
    storage.put(fresh.key, new Uint8Array(1), 'image/webp');
    expect(await handle('ana', { assetIds: [A] })).toStrictEqual({ ok: true });
    expect(storage.calls).toStrictEqual([`delete:${fresh.key}`]);
    expect(store.calls).toStrictEqual([`unusedAmong:${A}`, `remove:${A}`]);
    expect(store.rows).toStrictEqual([]);
  });

  test('keeps a file that something still uses, one of someone else, one not named and one still pending', async () => {
    const { store, storage, handle } = setup();
    store.seed({ id: A, owner_id: 'ana' });
    store.used.add(A);
    store.seed({ id: B, owner_id: 'ben' });
    store.seed({ id: C, owner_id: 'ana' });
    store.seed({ id: 'pending', owner_id: 'ana', status: 'pending' });
    const ids = [A, B, 'a0000000-0000-4000-8000-0000000000ff'];
    expect(await handle('ana', { assetIds: ids })).toStrictEqual({ ok: true });
    expect(store.rows.map((row) => row.id)).toStrictEqual([A, B, C, 'pending']);
    expect(storage.calls).toStrictEqual([]);
  });

  test('forgets only the ones named, each once, in the case the store knows them', async () => {
    const { store, handle } = setup();
    store.seed({ id: A, owner_id: 'ana' });
    store.seed({ id: B, owner_id: 'ana' });
    store.seed({ id: C, owner_id: 'ana' });
    await handle('ana', { assetIds: [A.toUpperCase(), C, A] });
    expect(store.calls).toStrictEqual([`unusedAmong:${A},${C}`, `remove:${A}`, `remove:${C}`]);
    expect(store.rows.map((row) => row.id)).toStrictEqual([B]);
  });

  test.each([[null], [{}], [{ assetIds: [] }], [{ assetIds: ['nope'] }], [{ assetIds: A }]])(
    'a body of %j is invalid and forgets nothing',
    async (body) => {
      const { store, storage, handle } = setup();
      store.seed({ id: A, owner_id: 'ana' });
      expect(await handle('ana', body)).toStrictEqual({ ok: false, error: 'invalid_request' });
      expect(store.calls).toStrictEqual([]);
      expect(storage.calls).toStrictEqual([]);
    },
  );
});

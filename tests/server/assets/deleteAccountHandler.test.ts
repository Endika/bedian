import { describe, expect, test } from 'vitest';
import { createDeleteAccountHandler } from '../../../src/server/assets/deleteAccountHandler';
import { createFakeAssetStore, createFakeObjectStorage } from '../../fakes/fakeAssets';

describe('deleting an account', () => {
  test('deletes the objects under their prefix, and only then the account, and nobody else’s', async () => {
    const store = createFakeAssetStore();
    const storage = createFakeObjectStorage();
    store.seed({ id: 'a1', owner_id: 'ana' });
    store.seed({ id: 'b1', owner_id: 'ben' });
    storage.put('u/ana/a1.webp', new Uint8Array(1), 'image/webp');
    storage.put('u/ana/orphan.webp', new Uint8Array(1), 'image/webp');
    storage.put('u/ana2/x.webp', new Uint8Array(1), 'image/webp');
    storage.put('u/ben/b1.webp', new Uint8Array(1), 'image/webp');
    const handle = createDeleteAccountHandler({ store, storage });
    expect(await handle('ana')).toStrictEqual({ ok: true });
    expect([...storage.objects.keys()].sort()).toStrictEqual(['u/ana2/x.webp', 'u/ben/b1.webp']);
    expect(storage.calls).toStrictEqual(['deletePrefix:u/ana/']);
    expect(store.calls).toStrictEqual(['deleteAccount:ana']);
    expect(store.rows.map((row) => row.id)).toStrictEqual(['b1']);
  });

  test('if the storage fails the account stays, so the request can be repeated', async () => {
    const store = createFakeAssetStore();
    const storage = createFakeObjectStorage();
    store.seed({ id: 'a1', owner_id: 'ana' });
    storage.removePrefix = async () => {
      throw new Error('storage unavailable');
    };
    const handle = createDeleteAccountHandler({ store, storage });
    await expect(handle('ana')).rejects.toThrow('storage unavailable');
    expect(store.calls).toStrictEqual([]);
    expect(store.rows).toHaveLength(1);
  });

  test('if the account cannot be deleted the objects are already gone and a retry finishes it', async () => {
    const store = createFakeAssetStore();
    const storage = createFakeObjectStorage();
    storage.put('u/ana/a1.webp', new Uint8Array(1), 'image/webp');
    store.deleteAccount = async () => {
      throw new Error('database unavailable');
    };
    const handle = createDeleteAccountHandler({ store, storage });
    await expect(handle('ana')).rejects.toThrow('database unavailable');
    expect(storage.objects.size).toBe(0);
    expect(
      await createDeleteAccountHandler({ store: createFakeAssetStore(), storage })('ana'),
    ).toStrictEqual({ ok: true });
  });
});

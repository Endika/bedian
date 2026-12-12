import { describe, expect, test } from 'vitest';
import { createPurgeAssetsHandler } from '../../../src/server/assets/purgeAssetsHandler';
import { createFakeAssetStore, createFakeObjectStorage } from '../../fakes/fakeAssets';

describe('purging the files of a person', () => {
  test('deletes the objects under their prefix and then their rows, and nobody else’s', async () => {
    const store = createFakeAssetStore();
    const storage = createFakeObjectStorage();
    store.seed({ id: 'a1', owner_id: 'ana' });
    store.seed({ id: 'b1', owner_id: 'ben' });
    storage.put('u/ana/a1.webp', new Uint8Array(1), 'image/webp');
    storage.put('u/ana/orphan.webp', new Uint8Array(1), 'image/webp');
    storage.put('u/ana2/x.webp', new Uint8Array(1), 'image/webp');
    storage.put('u/ben/b1.webp', new Uint8Array(1), 'image/webp');
    const handle = createPurgeAssetsHandler({ store, storage });
    expect(await handle('ana')).toStrictEqual({ ok: true });
    expect([...storage.objects.keys()].sort()).toStrictEqual(['u/ana2/x.webp', 'u/ben/b1.webp']);
    expect(storage.calls).toStrictEqual(['deletePrefix:u/ana/']);
    expect(store.rows.map((row) => row.id)).toStrictEqual(['b1']);
    expect(store.calls).toStrictEqual(['removeAll:ana']);
  });

  test('if the storage fails the rows stay, so the purge can be tried again', async () => {
    const store = createFakeAssetStore();
    const storage = createFakeObjectStorage();
    store.seed({ id: 'a1', owner_id: 'ana' });
    storage.removePrefix = async () => {
      throw new Error('storage unavailable');
    };
    const handle = createPurgeAssetsHandler({ store, storage });
    await expect(handle('ana')).rejects.toThrow('storage unavailable');
    expect(store.rows).toHaveLength(1);
  });
});

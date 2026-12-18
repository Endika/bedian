import { describe, expect, test } from 'vitest';
import {
  forgettingDroppedBackgrounds,
  forgettingDroppedPortraits,
} from '../../../src/application/assets/forgetReplaced';
import { simpleMap } from '../../domain/board/mapFixtures';
import { fighterCharacter } from '../../domain/character/creationFixtures';
import { createFakeAssetGatewayStore } from '../../fakes/fakeAssetGateway';
import { createFakeCharacterStore } from '../../fakes/fakeCharacters';
import { createFakeMapStore } from '../../fakes/fakeMaps';

const MAP = '22222222-2222-4222-8222-222222222222';
const CHARACTER = '11111111-1111-4111-8111-111111111111';
const OLD = 'a0000000-0000-4000-8000-000000000001';
const NEW = 'a0000000-0000-4000-8000-000000000002';

const withBackground = (assetId: string | null) => ({
  ...simpleMap(),
  background: assetId === null ? null : { assetId },
});

function setupMaps(background: string | null = OLD) {
  const files = createFakeAssetGatewayStore();
  files.store.seed({ id: OLD, owner_id: 'ana' });
  files.store.seed({ id: NEW, owner_id: 'ana' });
  const mapStore = createFakeMapStore();
  const raw = mapStore.as('ana');
  const maps = forgettingDroppedBackgrounds(raw, files.as('ana'));
  const ready = raw.create({ id: MAP, name: 'Cave', map: withBackground(background) });
  const stored = async () => {
    await ready;
    const found = await raw.get(MAP);
    if (!found.ok || !found.value) throw new Error('no map');
    return found.value;
  };
  const ids = () => files.store.rows.map((row) => row.id);
  return { files, raw, maps, stored, ids };
}

describe('forgetting the background a map dropped', () => {
  test('replacing the background forgets the old file at once, object and row', async () => {
    const { files, maps, stored, ids } = setupMaps();
    const before = await stored();
    const saved = await maps.update(
      { id: MAP, name: 'Cave', map: withBackground(NEW) },
      before.updatedAt,
    );
    expect(saved.ok).toBe(true);
    expect(ids()).toStrictEqual([NEW]);
    expect(files.store.calls).toStrictEqual([`unusedAmong:${OLD}`, `remove:${OLD}`]);
  });

  test('removing the background forgets it too', async () => {
    const { maps, stored, ids } = setupMaps();
    const before = await stored();
    await maps.update({ id: MAP, name: 'Cave', map: withBackground(null) }, before.updatedAt);
    expect(ids()).toStrictEqual([NEW]);
  });

  test('keeping the background, or a map that had none, forgets nothing', async () => {
    const kept = setupMaps();
    const before = await kept.stored();
    await kept.maps.update({ id: MAP, name: 'Other', map: withBackground(OLD) }, before.updatedAt);
    expect(kept.files.store.calls).toStrictEqual([]);

    const none = setupMaps(null);
    const first = await none.stored();
    await none.maps.update({ id: MAP, name: 'Cave', map: withBackground(NEW) }, first.updatedAt);
    expect(none.files.store.calls).toStrictEqual([]);
    expect(none.ids()).toStrictEqual([OLD, NEW]);
  });

  test('a save that fails forgets nothing', async () => {
    const { files, maps } = setupMaps();
    const saved = await maps.update(
      { id: MAP, name: 'Cave', map: withBackground(NEW) },
      'a stale version',
    );
    expect(saved).toStrictEqual({ ok: false, error: 'conflict' });
    expect(files.store.calls).toStrictEqual([]);
  });

  test('deleting the map forgets its background', async () => {
    const { files, maps, stored, ids } = setupMaps();
    await stored();
    expect(await maps.delete(MAP)).toStrictEqual({ ok: true, value: null });
    expect(ids()).toStrictEqual([NEW]);
    expect(files.store.calls).toStrictEqual([`unusedAmong:${OLD}`, `remove:${OLD}`]);
  });

  test('a delete that fails forgets nothing, even when the map had a background', async () => {
    const { files, raw, stored } = setupMaps();
    await stored();
    const refusing = forgettingDroppedBackgrounds(
      { ...raw, delete: async () => ({ ok: false, error: 'not_found' }) },
      files.as('ana'),
    );
    expect(await refusing.delete(MAP)).toStrictEqual({ ok: false, error: 'not_found' });
    expect(files.store.calls).toStrictEqual([]);
  });

  test('deleting a map with no background, or one that is not there, forgets nothing', async () => {
    const none = setupMaps(null);
    await none.stored();
    await none.maps.delete(MAP);
    expect(await none.maps.delete(MAP)).toStrictEqual({ ok: false, error: 'not_found' });
    expect(none.files.store.calls).toStrictEqual([]);
  });

  test('a background that something else still uses is kept', async () => {
    const { files, maps, stored, ids } = setupMaps();
    await stored();
    files.store.used.add(OLD);
    await maps.delete(MAP);
    expect(ids()).toStrictEqual([OLD, NEW]);
    expect(files.store.calls).toStrictEqual([`unusedAmong:${OLD}`]);
  });

  test('when the server cannot forget it the action still succeeds', async () => {
    const { files, raw, stored } = setupMaps();
    await stored();
    const failing = forgettingDroppedBackgrounds(raw, {
      tidy: async () => ({ ok: false, error: 'network' }),
    });
    expect(await failing.delete(MAP)).toStrictEqual({ ok: true, value: null });
    expect(files.store.rows).toHaveLength(2);
  });

  test('when the old background cannot be read nothing is forgotten and the action still happens', async () => {
    const { files, raw, stored } = setupMaps();
    await stored();
    const blind = forgettingDroppedBackgrounds(
      { ...raw, get: async () => ({ ok: false, error: 'network' }) },
      files.as('ana'),
    );
    expect(await blind.delete(MAP)).toStrictEqual({ ok: true, value: null });
    expect(files.store.calls).toStrictEqual([]);
  });

  test('the rest of the library is untouched', async () => {
    const { raw, maps } = setupMaps();
    expect(await maps.list()).toStrictEqual(await raw.list());
  });
});

async function setupPortraits(portrait: string | null = OLD) {
  const files = createFakeAssetGatewayStore();
  files.store.seed({ id: OLD, owner_id: 'ana', kind: 'portrait' });
  files.store.seed({ id: NEW, owner_id: 'ana', kind: 'portrait' });
  const raw = createFakeCharacterStore().as('ana');
  await raw.create(fighterCharacter({ id: CHARACTER }), 'srd-5.2');
  await raw.setPortrait(CHARACTER, portrait);
  const characters = forgettingDroppedPortraits(raw, files.as('ana'));
  return { files, raw, characters, ids: () => files.store.rows.map((row) => row.id) };
}

describe('forgetting the portrait a character dropped', () => {
  test('a new portrait forgets the old file at once', async () => {
    const { files, raw, characters, ids } = await setupPortraits();
    expect(await characters.setPortrait(CHARACTER, NEW)).toStrictEqual({ ok: true, value: null });
    expect(await raw.portrait(CHARACTER)).toStrictEqual({ ok: true, value: NEW });
    expect(ids()).toStrictEqual([NEW]);
    expect(files.store.calls).toStrictEqual([`unusedAmong:${OLD}`, `remove:${OLD}`]);
  });

  test('removing the portrait forgets it too', async () => {
    const { characters, ids } = await setupPortraits();
    await characters.setPortrait(CHARACTER, null);
    expect(ids()).toStrictEqual([NEW]);
  });

  test('giving the same portrait again, or the first one, forgets nothing', async () => {
    const same = await setupPortraits();
    await same.characters.setPortrait(CHARACTER, OLD);
    expect(same.files.store.calls).toStrictEqual([]);

    const first = await setupPortraits(null);
    await first.characters.setPortrait(CHARACTER, NEW);
    expect(first.files.store.calls).toStrictEqual([]);
  });

  test('a change that fails forgets nothing, even when the character had a portrait', async () => {
    const { files, raw } = await setupPortraits();
    const refusing = forgettingDroppedPortraits(
      { ...raw, setPortrait: async () => ({ ok: false, error: 'not_found' }) },
      files.as('ana'),
    );
    expect(await refusing.setPortrait(CHARACTER, NEW)).toStrictEqual({
      ok: false,
      error: 'not_found',
    });
    expect(files.store.calls).toStrictEqual([]);
  });

  test('a change that fails forgets nothing', async () => {
    const { files, characters } = await setupPortraits();
    expect(await characters.setPortrait('33333333-3333-4333-8333-333333333333', NEW)).toStrictEqual(
      { ok: false, error: 'not_found' },
    );
    expect(files.store.calls).toStrictEqual([]);
  });

  test('when the old portrait cannot be read nothing is forgotten and the change still happens', async () => {
    const { files, raw } = await setupPortraits();
    const blind = forgettingDroppedPortraits(
      { ...raw, portrait: async () => ({ ok: false, error: 'network' }) },
      files.as('ana'),
    );
    expect(await blind.setPortrait(CHARACTER, NEW)).toStrictEqual({ ok: true, value: null });
    expect(files.store.calls).toStrictEqual([]);
  });

  test('a portrait that something else uses is kept', async () => {
    const { files, characters, ids } = await setupPortraits();
    files.store.used.add(OLD);
    await characters.setPortrait(CHARACTER, NEW);
    expect(ids()).toStrictEqual([OLD, NEW]);
  });
});

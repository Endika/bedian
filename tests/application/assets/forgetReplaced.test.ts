import { describe, expect, test } from 'vitest';
import {
  forgettingDeletedBoardBackground,
  forgettingDeletedCampaignBackgrounds,
  forgettingDroppedBackgrounds,
  forgettingDroppedPortraits,
} from '../../../src/application/assets/forgetReplaced';
import type { BoardGateway, BoardSummary } from '../../../src/application/board/BoardGateway';
import { simpleMap } from '../../domain/board/mapFixtures';
import { fighterCharacter } from '../../domain/character/creationFixtures';
import { createFakeAssetGatewayStore } from '../../fakes/fakeAssetGateway';
import { createFakeCampaignStore } from '../../fakes/fakeCampaigns';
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
});

describe('forgetting the portrait of a deleted character', () => {
  test('deleting the character forgets its portrait at once, after reading it', async () => {
    const { files, raw, characters, ids } = await setupPortraits();
    expect(await characters.delete(CHARACTER)).toStrictEqual({ ok: true, value: null });
    expect(await raw.get(CHARACTER)).toStrictEqual({ ok: true, value: null });
    expect(ids()).toStrictEqual([NEW]);
    expect(files.store.calls).toStrictEqual([`unusedAmong:${OLD}`, `remove:${OLD}`]);
  });

  test('a delete that fails forgets nothing, even when the character had a portrait', async () => {
    const { files, raw } = await setupPortraits();
    const refusing = forgettingDroppedPortraits(
      { ...raw, delete: async () => ({ ok: false, error: 'not_found' }) },
      files.as('ana'),
    );
    expect(await refusing.delete(CHARACTER)).toStrictEqual({ ok: false, error: 'not_found' });
    expect(files.store.calls).toStrictEqual([]);
  });

  test('a portrait that something else uses is kept', async () => {
    const { files, characters, ids } = await setupPortraits();
    files.store.used.add(OLD);
    await characters.delete(CHARACTER);
    expect(ids()).toStrictEqual([OLD, NEW]);
    expect(files.store.calls).toStrictEqual([`unusedAmong:${OLD}`]);
  });
});

const THIRD = 'a0000000-0000-4000-8000-000000000003';

const board = (id: string, backgroundAssetId?: string | null): BoardSummary => ({
  id,
  name: id,
  version: 1,
  createdAt: 'x',
  active: false,
  ...(backgroundAssetId === undefined ? {} : { backgroundAssetId }),
});

function setupCampaigns(listed: BoardSummary[] | null = [board('b1', OLD)]) {
  const files = createFakeAssetGatewayStore();
  for (const id of [OLD, NEW, THIRD]) files.store.seed({ id, owner_id: 'ana' });
  const campaignStore = createFakeCampaignStore();
  const campaignId = campaignStore.seedCampaign('ana', 'Mesa');
  const raw = campaignStore.as('ana');
  const boards = {
    listBoards: async () =>
      listed ? ({ ok: true, value: listed } as const) : ({ ok: false, error: 'network' } as const),
  };
  const campaigns = forgettingDeletedCampaignBackgrounds(raw, boards, files.as('ana'));
  return { files, raw, campaigns, campaignId, ids: () => files.store.rows.map((row) => row.id) };
}

describe('forgetting the background of a deleted board', () => {
  const setupBoards = (ok = true) => {
    const files = createFakeAssetGatewayStore();
    files.store.seed({ id: OLD, owner_id: 'ana' });
    const reply = ok
      ? ({ ok: true, value: null } as const)
      : ({ ok: false, error: 'network' } as const);
    const raw = { deleteBoard: async () => reply } as unknown as BoardGateway;
    const boards = forgettingDeletedBoardBackground(raw, files.as('ana'));
    return { files, boards, reply, ids: () => files.store.rows.map((row) => row.id) };
  };

  test('deleting it forgets its background at once', async () => {
    const { boards, reply, ids } = setupBoards();
    expect(await boards.deleteBoard(board('b1', OLD))).toBe(reply);
    expect(ids()).toStrictEqual([]);
  });

  test('a background that its map or another board still uses is kept', async () => {
    const { files, boards, ids } = setupBoards();
    files.store.used.add(OLD);
    await boards.deleteBoard(board('b1', OLD));
    expect(ids()).toStrictEqual([OLD]);
  });

  test('a delete that fails, or a board with no background, asks for nothing', async () => {
    const failing = setupBoards(false);
    expect(await failing.boards.deleteBoard(board('b1', OLD))).toBe(failing.reply);
    expect(failing.files.store.calls).toStrictEqual([]);
    const bare = setupBoards();
    await bare.boards.deleteBoard(board('b1', null));
    expect(bare.files.store.calls).toStrictEqual([]);
  });
});

describe('forgetting the backgrounds of a deleted campaign', () => {
  test('deleting it forgets the backgrounds of its boards at once, each once', async () => {
    const { files, campaigns, campaignId, ids } = setupCampaigns([
      board('b1', OLD),
      board('b2', NEW),
      board('b3', OLD),
    ]);
    expect(await campaigns.deleteCampaign(campaignId)).toStrictEqual({ ok: true, value: null });
    expect(ids()).toStrictEqual([THIRD]);
    expect(files.store.calls).toStrictEqual([
      `unusedAmong:${OLD},${NEW}`,
      `remove:${OLD}`,
      `remove:${NEW}`,
    ]);
  });

  test('a background that a map still uses is kept', async () => {
    const { files, campaigns, campaignId, ids } = setupCampaigns();
    files.store.used.add(OLD);
    await campaigns.deleteCampaign(campaignId);
    expect(ids()).toStrictEqual([OLD, NEW, THIRD]);
    expect(files.store.calls).toStrictEqual([`unusedAmong:${OLD}`]);
  });

  test('a delete that fails forgets nothing, even when the boards had backgrounds', async () => {
    const { files, campaigns } = setupCampaigns();
    expect(await campaigns.deleteCampaign('not-a-campaign')).toStrictEqual({
      ok: false,
      error: 'forbidden',
    });
    expect(files.store.calls).toStrictEqual([]);
  });

  test('boards with no background, or no boards at all, ask the server for nothing', async () => {
    for (const listed of [[board('b1', null), board('b2', ''), board('b3')], []]) {
      const asked: (readonly string[])[] = [];
      const { raw, campaignId } = setupCampaigns();
      const recording = forgettingDeletedCampaignBackgrounds(
        raw,
        { listBoards: async () => ({ ok: true, value: listed }) },
        {
          tidy: async (ids) => {
            asked.push(ids);
            return { ok: true, value: null };
          },
        },
      );
      expect(await recording.deleteCampaign(campaignId)).toStrictEqual({ ok: true, value: null });
      expect(asked).toStrictEqual([]);
    }
  });
});

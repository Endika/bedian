import { expect, test } from 'vitest';
import { WENT_TO_NEW_BOARD_MESSAGE } from '../../../../src/application/board/goToPlace';
import {
  QUICK_MAP_COLUMNS,
  QUICK_MAP_NAME,
  QUICK_MAP_ROWS,
  startOnBlankMap,
  startOnMap,
} from '../../../../src/application/campaign/play/quickStart';
import { openMap } from '../../../domain/board/moveFixtures';
import { createFakeBoard } from '../../../fakes/fakeBoard';
import { createFakeMapStore } from '../../../fakes/fakeMaps';
import { board } from '../../../server/board/boardFixtures';

const CAMPAIGN = board().campaignId;
const MAP = 'e0000000-0000-4000-8000-000000000001';
const READY = { status: 'ready', maps: [], total: 0 } as const;

function start() {
  const fake = createFakeBoard(board());
  fake.store.setRole('gm', 'gm');
  fake.library.add('gm', MAP, openMap(8, 8));
  return fake;
}

test('starts on a map of the library: the board is made and the table is on it', async () => {
  const outcome = await startOnMap(start().as('gm'), CAMPAIGN, MAP);
  expect(outcome).toStrictEqual({ ok: true, boardId: expect.any(String), made: null });
});

test('says why a map that is not there cannot be started on', async () => {
  const outcome = await startOnMap(
    start().as('gm'),
    CAMPAIGN,
    'e0000000-0000-4000-8000-0000000000ff',
  );
  expect(outcome.ok).toBe(false);
  expect(outcome).toHaveProperty('message');
});

test('starts on a new blank map of the quick size, which stays in the library', async () => {
  const fake = start();
  const store = createFakeMapStore();
  const owned = store.as('gm');
  const maps = {
    ...owned,
    create: async (draft: Parameters<typeof owned.create>[0]) => {
      fake.library.add('gm', draft.id, draft.map);
      return owned.create(draft);
    },
  };
  const outcome = await startOnBlankMap({ board: fake.as('gm'), maps }, CAMPAIGN, READY);
  expect(outcome.ok).toBe(true);
  if (!outcome.ok) return;
  expect(outcome.made).toMatchObject({
    name: QUICK_MAP_NAME,
    width: QUICK_MAP_COLUMNS,
    height: QUICK_MAP_ROWS,
  });
  const listed = await owned.outline();
  expect(listed.ok && listed.value.total).toBe(1);
  void WENT_TO_NEW_BOARD_MESSAGE;
});

test('takes the blank map out of the library again when no board could be made from it', async () => {
  const store = createFakeMapStore();
  const maps = store.as('gm');
  const outcome = await startOnBlankMap({ board: start().as('gm'), maps }, CAMPAIGN, READY);
  expect(outcome.ok).toBe(false);
  const listed = await maps.outline();
  expect(listed.ok && listed.value.total).toBe(0);
});

test('says the library is full and makes no board', async () => {
  const maps = createFakeMapStore().as('gm');
  const outcome = await startOnBlankMap({ board: start().as('gm'), maps }, CAMPAIGN, {
    ...READY,
    total: 100,
  });
  expect(outcome.ok).toBe(false);
});

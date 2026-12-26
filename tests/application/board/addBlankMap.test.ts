import { expect, test } from 'vitest';
import { addBlankMap } from '../../../src/application/board/addBlankMap';
import { mapErrorMessage } from '../../../src/application/board/messages';
import { createFakeMapStore } from '../../fakes/fakeMaps';

const READY = { status: 'ready', maps: [], total: 0 } as const;
const MAP = 'e0000000-0000-4000-8000-000000000002';

test('keeps a blank map in the library under the id it is given', async () => {
  const maps = createFakeMapStore().as('ana');
  const outcome = await addBlankMap(maps, READY, MAP, 'Sala', 7, 5);
  expect(outcome).toMatchObject({
    ok: true,
    map: { id: MAP, name: 'Sala', width: 7, height: 5 },
  });
  const listed = await maps.outline();
  expect(listed.ok && listed.value.maps.map((map) => map.id)).toStrictEqual([MAP]);
});

test('says the library is full without trying', async () => {
  const store = createFakeMapStore();
  const outcome = await addBlankMap(store.as('ana'), { ...READY, total: 100 }, MAP, 'Sala', 7, 5);
  expect(outcome).toStrictEqual({ ok: false, message: mapErrorMessage('too_many') });
  expect(store.calls).not.toContain('create');
});

test('says why the library refused', async () => {
  const maps = createFakeMapStore({ failWith: 'network' }).as('ana');
  const outcome = await addBlankMap(maps, READY, MAP, 'Sala', 7, 5);
  expect(outcome).toStrictEqual({ ok: false, message: mapErrorMessage('network') });
});

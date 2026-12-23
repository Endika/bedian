import { expect, test } from 'vitest';
import { addBlankMap } from '../../../src/application/board/addBlankMap';
import { mapErrorMessage } from '../../../src/application/board/messages';
import { createFakeMapStore } from '../../fakes/fakeMaps';

const READY = { status: 'ready', maps: [], total: 0 } as const;

test('says the library is full without trying', async () => {
  const store = createFakeMapStore();
  const outcome = await addBlankMap(store.as('ana'), { ...READY, total: 100 }, 'Sala', 7, 5);
  expect(outcome).toStrictEqual({ ok: false, message: mapErrorMessage('too_many') });
  expect(store.calls).not.toContain('create');
});

test('says why the library refused', async () => {
  const maps = createFakeMapStore({ failWith: 'network' }).as('ana');
  const outcome = await addBlankMap(maps, READY, 'Sala', 7, 5);
  expect(outcome).toStrictEqual({ ok: false, message: mapErrorMessage('network') });
});

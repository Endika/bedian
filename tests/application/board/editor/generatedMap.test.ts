import { expect, test } from 'vitest';
import {
  createDraftStore,
  type DraftStorage,
  NEVER_SAVED,
} from '../../../../src/application/board/editor/draftStore';
import { keepGeneratedMap } from '../../../../src/application/board/editor/generatedMap';
import { simpleMap } from '../../../domain/board/mapFixtures';

const ID = '11111111-1111-4111-8111-111111111111';

function memory(): DraftStorage {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  };
}

test('keeps the map as the draft of a map that was never saved, under the name the AI gave it', () => {
  const drafts = createDraftStore(memory(), 'ana');
  const map = simpleMap();
  expect(keepGeneratedMap(drafts, { name: 'Cripta', map }, ID)).toBe(true);
  expect(drafts.load(ID)).toStrictEqual({ name: 'Cripta', map, baseUpdatedAt: NEVER_SAVED });
});

test('says so when the browser refuses to keep it', () => {
  const refusing: DraftStorage = {
    getItem: () => null,
    setItem: () => {
      throw new Error('full');
    },
    removeItem: () => {},
  };
  expect(
    keepGeneratedMap(createDraftStore(refusing, 'ana'), { name: 'Cripta', map: simpleMap() }, ID),
  ).toBe(false);
});

import { describe, expect, test } from 'vitest';
import {
  chatDraftPrefix,
  createChatDraftStore,
  EMPTY_DRAFT,
} from '../../../src/application/gamelog/chatDraft';

function storage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

const KEY = `${chatDraftPrefix('ana')}c1`;

describe('the chat draft', () => {
  test('starts empty, as an action', () => {
    expect(createChatDraftStore(storage(), 'ana', 'c1').load()).toStrictEqual(EMPTY_DRAFT);
    expect(EMPTY_DRAFT).toStrictEqual({ style: 'action', text: '' });
  });

  test('is kept per person and per table, and read back', () => {
    const target = storage();
    createChatDraftStore(target, 'ana', 'c1').save({ style: 'speech', text: 'Hola' });
    expect([...target.data.keys()]).toStrictEqual([KEY]);
    expect(createChatDraftStore(target, 'ana', 'c1').load()).toStrictEqual({
      style: 'speech',
      text: 'Hola',
    });
    expect(createChatDraftStore(target, 'ana', 'c2').load()).toStrictEqual(EMPTY_DRAFT);
    expect(createChatDraftStore(target, 'eva', 'c1').load()).toStrictEqual(EMPTY_DRAFT);
  });

  test('is removed when the text is emptied', () => {
    const target = storage();
    const store = createChatDraftStore(target, 'ana', 'c1');
    store.save({ style: 'ooc', text: 'x' });
    store.save({ style: 'ooc', text: '' });
    expect(target.data.size).toBe(0);
  });

  test.each([
    ['not JSON', 'nope'],
    ['null', 'null'],
    ['a style that does not exist', '{"style":"shout","text":"x"}'],
    ['a text that is not text', '{"style":"ooc","text":4}'],
    ['no text', '{"style":"ooc"}'],
  ])('is empty when what was kept is %s', (_name, raw) => {
    expect(createChatDraftStore(storage({ [KEY]: raw }), 'ana', 'c1').load()).toStrictEqual(
      EMPTY_DRAFT,
    );
  });

  test('does not fail without storage or with one that refuses', () => {
    const refusing = {
      getItem: () => {
        throw new Error('no');
      },
      setItem: () => {
        throw new Error('no');
      },
      removeItem: () => {
        throw new Error('no');
      },
    };
    for (const target of [null, refusing]) {
      const store = createChatDraftStore(target, 'ana', 'c1');
      expect(store.load()).toStrictEqual(EMPTY_DRAFT);
      expect(() => store.save({ style: 'ooc', text: 'x' })).not.toThrow();
      expect(() => store.save({ style: 'ooc', text: '' })).not.toThrow();
    }
  });
});

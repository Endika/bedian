import { describe, expect, test, vi } from 'vitest';
import {
  type Clipboard,
  clipboardKey,
  readClipboard,
  standingAfterCut,
  writeClipboard,
} from '../../../../src/application/board/table/clipboard';
import { MAX_PASTED_TOKENS } from '../../../../src/domain/board/BoardToken';

const token = (label: string) => ({
  label,
  side: 'party' as const,
  category: 'large' as const,
  ambientScript: null,
  monsterId: null,
  speedFeet: 25,
  hidden: false,
  noticeDc: null,
  ownerId: 'u1',
  characterId: null,
  dx: 1,
  dy: 2,
});
const copy: Clipboard = { formation: [token('Aldara')], cut: null };
const cut: Clipboard = {
  formation: [
    token('Aldara'),
    { ...token('Guardia'), ambientScript: 'guardia-de-ronda', noticeDc: 12 },
  ],
  cut: { boardId: 'b1', tokenIds: ['t1', 't2'] },
};

function memory() {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
}

describe('the clipboard key', () => {
  test('is one per campaign', () => {
    expect(clipboardKey('c1')).toBe('bedian.table.clipboard.v4.c1');
    expect(clipboardKey('c2')).not.toBe(clipboardKey('c1'));
  });
});

describe('keeping the clipboard', () => {
  test.each([copy, cut])('is read back as it was written, a copy or a cut', (value) => {
    const storage = memory();
    writeClipboard(storage, 'c1', value);
    expect(storage.values.get('bedian.table.clipboard.v4.c1')).toBe(JSON.stringify(value));
    expect(readClipboard(storage, 'c1')).toStrictEqual(value);
  });

  test('is read from the same campaign and from no other', () => {
    const storage = memory();
    writeClipboard(storage, 'c1', copy);
    expect(readClipboard(storage, 'c2')).toBeNull();
  });

  test('writing none forgets it', () => {
    const storage = memory();
    writeClipboard(storage, 'c1', copy);
    writeClipboard(storage, 'c1', null);
    expect(storage.values.size).toBe(0);
    expect(readClipboard(storage, 'c1')).toBeNull();
  });

  test.each([
    ['text that is no JSON', '{'],
    ['JSON that is no clipboard', '{"formation":3}'],
    ['a formation with a token that is not one', '{"formation":[{"label":"x"}],"cut":null}'],
    [
      'a token without its script',
      JSON.stringify({ formation: [{ ...token('A'), ambientScript: undefined }], cut: null }),
    ],
    ['a clipboard without a cut', JSON.stringify({ formation: [token('A')] })],
    ['a formation with no tokens', '{"formation":[],"cut":null}'],
    [
      'a formation of more tokens than a paste holds',
      JSON.stringify({
        formation: Array.from({ length: MAX_PASTED_TOKENS + 1 }, () => token('A')),
        cut: null,
      }),
    ],
    [
      'a side that is unknown',
      JSON.stringify({ formation: [{ ...token('A'), side: 'x' }], cut: null }),
    ],
  ])('reads none from %s', (_name, raw) => {
    const storage = memory();
    storage.values.set(clipboardKey('c1'), raw);
    expect(readClipboard(storage, 'c1')).toBeNull();
  });

  test('takes as many tokens as a paste holds', () => {
    const storage = memory();
    const many = {
      formation: Array.from({ length: MAX_PASTED_TOKENS }, () => token('A')),
      cut: null,
    };
    writeClipboard(storage, 'c1', many);
    expect(readClipboard(storage, 'c1')?.formation).toHaveLength(MAX_PASTED_TOKENS);
  });

  test('without storage nothing is read and nothing is written', () => {
    expect(readClipboard(null, 'c1')).toBeNull();
    expect(() => writeClipboard(null, 'c1', copy)).not.toThrow();
  });

  test('a browser that refuses is no reason to fail', () => {
    const refusing = {
      getItem: vi.fn(() => {
        throw new Error('denied');
      }),
      setItem: vi.fn(() => {
        throw new Error('denied');
      }),
      removeItem: vi.fn(() => {
        throw new Error('denied');
      }),
    };
    expect(readClipboard(refusing, 'c1')).toBeNull();
    expect(() => writeClipboard(refusing, 'c1', copy)).not.toThrow();
    expect(() => writeClipboard(refusing, 'c1', null)).not.toThrow();
    expect(refusing.setItem).toHaveBeenCalledWith(clipboardKey('c1'), JSON.stringify(copy));
    expect(refusing.removeItem).toHaveBeenCalledWith(clipboardKey('c1'));
  });
});

describe('the tokens a paste must go around', () => {
  const tokens = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

  test('are all of them for a copy', () => {
    expect(standingAfterCut(tokens, null, 'b1')).toStrictEqual(tokens);
  });

  test('leave out the ones a cut takes away from this board', () => {
    expect(standingAfterCut(tokens, { boardId: 'b1', tokenIds: ['a', 'c'] }, 'b1')).toStrictEqual([
      { id: 'b' },
    ]);
  });

  test('are all of them when the cut comes from another board', () => {
    expect(standingAfterCut(tokens, { boardId: 'b2', tokenIds: ['a'] }, 'b1')).toStrictEqual(
      tokens,
    );
  });
});

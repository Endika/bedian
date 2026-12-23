import { describe, expect, it } from 'vitest';
import { isSideText } from '../../../../src/application/board/editor/sideRange';

describe('isSideText', () => {
  it('takes whole numbers from the shortest side to the longest, both included', () => {
    for (const text of ['5', '12', '60']) expect(isSideText(text)).toBe(true);
  });

  it('refuses a side shorter or longer than a map can have', () => {
    for (const text of ['0', '4', '61', '100']) expect(isSideText(text)).toBe(false);
  });
});

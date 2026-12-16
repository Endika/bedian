import { describe, expect, test } from 'vitest';
import { isUuid } from '../../../src/domain/shared/uuid';

const ID = 'a0000000-0000-4000-8000-000000000001';

describe('isUuid', () => {
  test('accepts a whole uuid in either case', () => {
    expect(isUuid(ID)).toBe(true);
    expect(isUuid(ID.toUpperCase())).toBe(true);
  });

  test('refuses anything else, even around a uuid', () => {
    for (const bad of [
      '',
      'x',
      `${ID}x`,
      `x${ID}`,
      ID.slice(1),
      7,
      null,
      undefined,
      [ID],
      { toString: () => ID },
    ]) {
      expect(isUuid(bad)).toBe(false);
    }
  });
});

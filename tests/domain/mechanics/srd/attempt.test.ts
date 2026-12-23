import { describe, expect, it } from 'vitest';
import { attempt } from '../../../../src/domain/mechanics/srd/attempt';

describe('attempt', () => {
  it('gives the value when the action works', () => {
    expect(attempt(() => 7)).toStrictEqual({ value: 7, issue: null });
  });

  it('leaves any other error alone', () => {
    expect(() =>
      attempt(() => {
        throw new TypeError('broken');
      }),
    ).toThrow('broken');
  });
});

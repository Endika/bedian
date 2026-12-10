import { describe, expect, it } from 'vitest';
import { CharacterRulesError } from '../../../../src/domain/character/CharacterRulesError';
import { attempt } from '../../../../src/domain/mechanics/srd/attempt';

describe('attempt', () => {
  it('gives the value when the action works', () => {
    expect(attempt(() => 7)).toStrictEqual({ value: 7, issue: null });
  });

  it('gives the reason of a rules error as an issue', () => {
    const failing = () => {
      throw new CharacterRulesError('unknown-feat', 'ghost');
    };
    expect(attempt(failing)).toStrictEqual({
      value: null,
      issue: { code: 'unknown-feat', subject: 'ghost', severity: 'error' },
    });
  });

  it('leaves any other error alone', () => {
    expect(() =>
      attempt(() => {
        throw new TypeError('broken');
      }),
    ).toThrow('broken');
  });
});

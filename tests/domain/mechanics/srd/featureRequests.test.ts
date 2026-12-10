import { describe, expect, it } from 'vitest';
import { optionMet } from '../../../../src/domain/mechanics/srd/featureRequests';

const option = (prerequisite?: { level?: number; optionId?: string }) => ({
  id: 'o',
  name: 'O',
  description: '',
  ...(prerequisite === undefined ? {} : { prerequisite }),
});

describe('optionMet', () => {
  it('is met with no prerequisite', () => {
    expect(optionMet(option(), 1, [])).toBe(true);
  });

  it('asks for the class level when it names one, inclusive', () => {
    expect(optionMet(option({ level: 5 }), 4, [])).toBe(false);
    expect(optionMet(option({ level: 5 }), 5, [])).toBe(true);
  });

  it('asks for the other option among the picks when it names one', () => {
    expect(optionMet(option({ optionId: 'x' }), 1, ['y'])).toBe(false);
    expect(optionMet(option({ optionId: 'x' }), 1, ['y', 'x'])).toBe(true);
  });

  it('asks for both when it names both', () => {
    const both = option({ level: 3, optionId: 'x' });
    expect(optionMet(both, 2, ['x'])).toBe(false);
    expect(optionMet(both, 3, [])).toBe(false);
    expect(optionMet(both, 3, ['x'])).toBe(true);
  });
});

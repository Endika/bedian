import { describe, expect, it } from 'vitest';
import { MechanicsError } from '../../../src/domain/mechanics/MechanicsError';

describe('MechanicsError', () => {
  it('is an error with its own name and message', () => {
    const error = new MechanicsError('x');
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('MechanicsError');
    expect(error.message).toBe('x');
  });
});

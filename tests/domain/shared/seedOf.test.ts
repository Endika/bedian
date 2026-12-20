import { describe, expect, test } from 'vitest';
import { seedOf } from '../../../src/domain/shared/seedOf';

describe('seedOf', () => {
  test('is the same for the same text and differs for another', () => {
    expect(seedOf('Cripta')).toBe(seedOf('Cripta'));
    expect(seedOf('Cripta')).not.toBe(seedOf('Cripto'));
    expect(seedOf('')).toBe(2166136261);
    expect(Number.isInteger(seedOf('x'))).toBe(true);
  });
});

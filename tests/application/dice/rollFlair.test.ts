import { describe, expect, test } from 'vitest';
import { FLAIR_LABELS, rollFlair } from '../../../src/application/dice/rollFlair';

const die = (sides: number, value: number, discarded = false) => ({
  term: 0,
  sides,
  value,
  discarded,
});

describe('rollFlair', () => {
  test('a natural 20 on a d20 is a critical and a natural 1 a fumble', () => {
    expect(rollFlair([die(20, 20)])).toBe('critical');
    expect(rollFlair([die(20, 1)])).toBe('fumble');
  });

  test('reads the die that counts, not the one that was dropped', () => {
    expect(rollFlair([die(20, 1, true), die(20, 17)])).toBeNull();
    expect(rollFlair([die(20, 5, true), die(20, 20)])).toBe('critical');
    expect(rollFlair([die(20, 20, true), die(20, 1, true)])).toBe('critical');
  });

  test('has nothing for a roll with no dice', () => {
    expect(rollFlair([])).toBeNull();
  });

  test('names each flair in Spanish', () => {
    expect(FLAIR_LABELS).toEqual({ critical: '¡Crítico!', fumble: '¡Pifia!' });
  });
});

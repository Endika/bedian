import { describe, expect, it } from 'vitest';
import { NEAR_SIGHT_FEET, srdVision } from '../../../../src/domain/mechanics/srd/srdVision';

const see = (level: 'bright' | 'dim' | 'dark', distance: number, darkvisionFeet: number) =>
  srdVision.perceivedLight(level, distance, { darkvisionFeet });

describe('srdVision', () => {
  it('sees bright and dim light as they are, and nothing far off in the dark, without darkvision', () => {
    expect(see('bright', 5, 0)).toBe('bright');
    expect(see('dim', 5, 0)).toBe('dim');
    expect(see('dark', 15, 0)).toBe('dark');
    expect(see('bright', 15, 0)).toBe('bright');
    expect(see('dim', 15, 0)).toBe('dim');
  });

  it('makes out the dark within near sight, with no darkvision, and is not given more by a distance of zero', () => {
    expect(NEAR_SIGHT_FEET).toBe(10);
    expect(see('dark', 0, 0)).toBe('dim');
    expect(see('dark', 10, 0)).toBe('dim');
    expect(see('dark', 10.5, 0)).toBe('dark');
    expect(see('dim', 0, 0)).toBe('dim');
    expect(see('dim', 10, 0)).toBe('dim');
    expect(see('bright', 5, 0)).toBe('bright');
  });

  it('reaches exactly as far as the range, and not a foot more', () => {
    expect(see('dark', 60, 60)).toBe('dim');
    expect(see('dim', 60, 60)).toBe('bright');
    expect(see('dark', 60.5, 60)).toBe('dark');
    expect(see('dim', 60.5, 60)).toBe('dim');
  });
});

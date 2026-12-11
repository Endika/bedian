import { describe, expect, it } from 'vitest';
import { srdVision } from '../../../../src/domain/mechanics/srd/srdVision';

const see = (level: 'bright' | 'dim' | 'dark', distance: number, darkvisionFeet: number) =>
  srdVision.perceivedLight(level, distance, { darkvisionFeet });

describe('srdVision', () => {
  it('sees bright and dim light as they are, and nothing in the dark, without darkvision', () => {
    expect(see('bright', 5, 0)).toBe('bright');
    expect(see('dim', 5, 0)).toBe('dim');
    expect(see('dark', 5, 0)).toBe('dark');
  });

  it('is not given darkvision by a distance of zero when it has none', () => {
    expect(see('dark', 0, 0)).toBe('dark');
    expect(see('dim', 0, 0)).toBe('dim');
  });

  it('turns dim light into bright and darkness into dim light within the range of darkvision', () => {
    expect(see('bright', 30, 60)).toBe('bright');
    expect(see('dim', 30, 60)).toBe('bright');
    expect(see('dark', 30, 60)).toBe('dim');
    expect(see('dark', 0, 60)).toBe('dim');
  });

  it('reaches exactly as far as the range, and not a foot more', () => {
    expect(see('dark', 60, 60)).toBe('dim');
    expect(see('dim', 60, 60)).toBe('bright');
    expect(see('dark', 60.5, 60)).toBe('dark');
    expect(see('dim', 60.5, 60)).toBe('dim');
  });

  it('measures distance in a straight line between the centres of cells, in feet', () => {
    expect(srdVision.distanceFeet(0, 0, 5)).toBe(0);
    expect(srdVision.distanceFeet(12, 0, 5)).toBe(60);
    expect(srdVision.distanceFeet(0, -12, 5)).toBe(60);
    expect(srdVision.distanceFeet(3, 4, 5)).toBe(25);
    expect(srdVision.distanceFeet(-3, -4, 5)).toBe(25);
    expect(srdVision.distanceFeet(3, 4, 10)).toBe(50);
    expect(srdVision.distanceFeet(1, 1, 5)).toBeCloseTo(7.0711, 4);
  });
});

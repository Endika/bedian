import { describe, expect, it } from 'vitest';
import type { VitalStatus } from '../../../../src/domain/mechanics/CombatPolicy';
import type { Sleeper } from '../../../../src/domain/mechanics/RestPolicy';
import { srdRest } from '../../../../src/domain/mechanics/srd/srdRest';

const sleeper = (overrides: Partial<Sleeper> = {}): Sleeper => ({
  status: 'up',
  hitPoints: 4,
  maxHitPoints: 20,
  temporaryHitPoints: 5,
  exhaustion: 3,
  spentHitDice: { '8': 2, '10': 1 },
  ...overrides,
});

describe('srdRest: who the long rest is for', () => {
  it.each<[VitalStatus, string]>([
    ['up', 'rests'],
    ['stable', 'wakes'],
    ['dying', 'refused'],
    ['down', 'refused'],
    ['dead', 'out'],
  ])('treats a creature that is %s as %s', (status, kind) => {
    expect(srdRest.longRestKind(status)).toBe(kind);
  });
});

describe('srdRest: the long rest', () => {
  it('rolls nothing', () => {
    expect(srdRest.longRestRoll(sleeper())).toBeNull();
  });

  it('gives back all the hit points and all the hit dice, takes the temporary points and one level of exhaustion', () => {
    expect(srdRest.afterLongRest(sleeper(), null)).toStrictEqual({
      status: 'up',
      hitPoints: 20,
      maxHitPoints: 20,
      temporaryHitPoints: 0,
      exhaustion: 2,
      spentHitDice: {},
    });
  });

  it('does not take exhaustion below 0', () => {
    expect(srdRest.afterLongRest(sleeper({ exhaustion: 0 }), null).exhaustion).toBe(0);
    expect(srdRest.afterLongRest(sleeper({ exhaustion: 1 }), null).exhaustion).toBe(0);
  });

  it('ignores what was rolled', () => {
    expect(srdRest.afterLongRest(sleeper(), 9)).toStrictEqual(
      srdRest.afterLongRest(sleeper(), null),
    );
  });

  it('only gets a stable creature up, with 1 hit point and nothing else', () => {
    const asleep = sleeper({ status: 'stable', hitPoints: 0 });
    expect(srdRest.afterLongRest(asleep, null)).toStrictEqual({ ...asleep, hitPoints: 1 });
  });

  it.each<VitalStatus>(['dying', 'down', 'dead'])(
    'leaves a creature that is %s as it is',
    (status) => {
      const asleep = sleeper({ status, hitPoints: 0 });
      expect(srdRest.afterLongRest(asleep, null)).toBe(asleep);
    },
  );
});

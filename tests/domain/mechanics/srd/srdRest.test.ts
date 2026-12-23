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
  hitDice: { '8': 3, '10': 2 },
  spentHitDice: { '8': 2, '10': 1 },
  constitutionModifier: 2,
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

  it('ignores what was rolled', () => {
    expect(srdRest.afterLongRest(sleeper(), 9)).toStrictEqual(
      srdRest.afterLongRest(sleeper(), null),
    );
  });

  it.each<VitalStatus>(['down'])('leaves a creature that is %s as it is', (status) => {
    const asleep = sleeper({ status, hitPoints: 0 });
    expect(srdRest.afterLongRest(asleep, null)).toBe(asleep);
  });
});

describe('srdRest: the short rest', () => {
  it.each<[VitalStatus, boolean]>([['down', false]])(
    'lets a creature that is %s start it: %s',
    (status, starts) => {
      expect(srdRest.shortRestStarts(status)).toBe(starts);
    },
  );

  it('rolls the die with the Constitution modifier', () => {
    expect(srdRest.hitDieRoll(sleeper(), 8)).toBe('1d8+2');
    expect(srdRest.hitDieRoll(sleeper({ constitutionModifier: 0 }), 8)).toBe('1d8+0');
    expect(srdRest.hitDieRoll(sleeper({ constitutionModifier: -3 }), 10)).toBe('1d10-3');
  });

  it.each<VitalStatus>(['down'])('rolls no die for a creature that is %s', (status) => {
    expect(srdRest.hitDieRoll(sleeper({ status, hitPoints: 0 }), 8)).toBeNull();
  });

  it('heals at least 1 hit point and never above the maximum', () => {
    expect(srdRest.afterHitDie(sleeper(), 8, 0).hitPoints).toBe(5);
    expect(srdRest.afterHitDie(sleeper(), 8, -2).hitPoints).toBe(5);
    expect(srdRest.afterHitDie(sleeper(), 8, 1).hitPoints).toBe(5);
    expect(srdRest.afterHitDie(sleeper({ hitPoints: 19 }), 8, 9).hitPoints).toBe(20);
    expect(srdRest.afterHitDie(sleeper({ hitPoints: 18 }), 8, 2).hitPoints).toBe(20);
    expect(srdRest.afterHitDie(sleeper({ hitPoints: 20 }), 8, 2).hitPoints).toBe(20);
  });
});

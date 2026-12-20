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

  it('gives back all the hit points and all the hit dice, takes the temporary points and one level of exhaustion', () => {
    expect(srdRest.afterLongRest(sleeper(), null)).toStrictEqual({
      status: 'up',
      hitPoints: 20,
      maxHitPoints: 20,
      temporaryHitPoints: 0,
      exhaustion: 2,
      hitDice: { '8': 3, '10': 2 },
      spentHitDice: {},
      constitutionModifier: 2,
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

describe('srdRest: the short rest', () => {
  it.each<[VitalStatus, boolean]>([
    ['up', true],
    ['stable', false],
    ['dying', false],
    ['down', false],
    ['dead', false],
  ])('lets a creature that is %s start it: %s', (status, starts) => {
    expect(srdRest.shortRestStarts(status)).toBe(starts);
  });

  it('pools the dice of the classes that share a die and keeps the others apart', () => {
    expect(
      srdRest.hitDicePool([
        { level: 5, die: 10 },
        { level: 5, die: 8 },
        { level: 2, die: 10 },
      ]),
    ).toStrictEqual({ '10': 7, '8': 5 });
    expect(srdRest.hitDicePool([])).toStrictEqual({});
  });

  it('counts the dice left of each size', () => {
    expect(srdRest.hitDiceLeft(sleeper())).toStrictEqual({ '8': 1, '10': 1 });
    expect(srdRest.hitDiceLeft(sleeper({ spentHitDice: {} }))).toStrictEqual({ '8': 3, '10': 2 });
    expect(srdRest.hitDiceLeft(sleeper({ hitDice: {} }))).toStrictEqual({});
  });

  it('rolls the die with the Constitution modifier', () => {
    expect(srdRest.hitDieRoll(sleeper(), 8)).toBe('1d8+2');
    expect(srdRest.hitDieRoll(sleeper({ constitutionModifier: 0 }), 8)).toBe('1d8+0');
    expect(srdRest.hitDieRoll(sleeper({ constitutionModifier: -3 }), 10)).toBe('1d10-3');
  });

  it('rolls a die only while one is left, of that size', () => {
    expect(srdRest.hitDieRoll(sleeper({ spentHitDice: { '8': 2 } }), 8)).toBe('1d8+2');
    expect(srdRest.hitDieRoll(sleeper({ spentHitDice: { '8': 3 } }), 8)).toBeNull();
    expect(srdRest.hitDieRoll(sleeper({ spentHitDice: { '8': 4 } }), 8)).toBeNull();
    expect(srdRest.hitDieRoll(sleeper({ spentHitDice: {} }), 12)).toBeNull();
    expect(srdRest.hitDieRoll(sleeper({ spentHitDice: {} }), 10)).toBe('1d10+2');
  });

  it.each<VitalStatus>(['stable', 'dying', 'down', 'dead'])(
    'rolls no die for a creature that is %s',
    (status) => {
      expect(srdRest.hitDieRoll(sleeper({ status, hitPoints: 0 }), 8)).toBeNull();
    },
  );

  it('heals what was rolled and counts the die as spent', () => {
    expect(srdRest.afterHitDie(sleeper(), 8, 6)).toStrictEqual(
      sleeper({ hitPoints: 10, spentHitDice: { '8': 3, '10': 1 } }),
    );
    expect(srdRest.afterHitDie(sleeper({ spentHitDice: {} }), 10, 6).spentHitDice).toStrictEqual({
      '10': 1,
    });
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

import { describe, expect, it } from 'vitest';
import { dayCostOf } from '../../../src/domain/mechanics/dayCost';
import type {
  DayCost,
  Diner,
  NeedState,
  Surroundings,
} from '../../../src/domain/mechanics/NeedsPolicy';
import { srdNeeds } from '../../../src/domain/mechanics/srd/srdNeeds';

const rested: NeedState = { exhaustion: 0, daysWithoutFood: 0, hungerLevels: 0, thirstLevels: 0 };

const diner = (id: string, overrides: Partial<Diner> = {}): Diner => ({
  id,
  boards: ['camp'],
  state: rested,
  rations: 0,
  fullWaterskins: 0,
  ...overrides,
});

const open: Surroundings = { foodHere: false, waterNear: false, corrections: {} };
const cost = (diners: Diner[], surroundings: Partial<Surroundings> = {}): DayCost =>
  srdNeeds.dayCost(diners, { ...open, ...surroundings });
const of = (result: DayCost, id: string) => result.diners.find((each) => each.id === id);

describe('dayCost: the rations', () => {
  it('has each one eat their own, and leaves what is left', () => {
    const result = cost([diner('a', { rations: 3 }), diner('b', { rations: 1 })]);
    expect(of(result, 'a')?.taken).toStrictEqual([{ fromId: 'a', rations: 1 }]);
    expect(of(result, 'b')?.taken).toStrictEqual([{ fromId: 'b', rations: 1 }]);
    expect(of(result, 'a')?.intake.food).toBe('all');
    expect(result.missing.rations).toBe(0);
  });

  it('has whoever has none take from the one that has most, once the others have eaten their own', () => {
    const result = cost([
      diner('hungry'),
      diner('poor', { rations: 1 }),
      diner('rich', { rations: 3 }),
    ]);
    expect(of(result, 'hungry')?.taken).toStrictEqual([{ fromId: 'rich', rations: 1 }]);
    expect(of(result, 'poor')?.taken).toStrictEqual([{ fromId: 'poor', rations: 1 }]);
    expect(of(result, 'rich')?.taken).toStrictEqual([{ fromId: 'rich', rations: 1 }]);
  });

  it('takes from the first on a tie and from the richest as the rations are spent', () => {
    const result = cost([
      diner('x'),
      diner('y'),
      diner('z'),
      diner('first', { rations: 3 }),
      diner('second', { rations: 3 }),
    ]);
    expect(of(result, 'x')?.taken).toStrictEqual([{ fromId: 'first', rations: 1 }]);
    expect(of(result, 'y')?.taken).toStrictEqual([{ fromId: 'second', rations: 1 }]);
    expect(of(result, 'z')?.taken).toStrictEqual([{ fromId: 'first', rations: 1 }]);
    expect(of(result, 'first')?.taken).toStrictEqual([{ fromId: 'first', rations: 1 }]);
  });

  it('has nobody spend a ration where there is food, and nobody lack any', () => {
    const result = cost([diner('a', { rations: 2 }), diner('b')], { foodHere: true });
    expect(result.diners.map(({ taken }) => taken)).toStrictEqual([[], []]);
    expect(result.diners.map(({ intake }) => intake.food)).toStrictEqual(['all', 'all']);
    expect(result.missing.rations).toBe(0);
  });
});

describe('dayCost: a profile that eats twice a day', () => {
  const twice = { ...srdNeeds, portionsPerDay: 2 };
  const run = (diners: Diner[]) => dayCostOf(twice, diners, open);

  it('eats up to what it needs and no more', () => {
    const result = run([diner('a', { rations: 5 }), diner('b', { rations: 1 })]);
    expect(of(result, 'a')?.taken).toStrictEqual([{ fromId: 'a', rations: 2 }]);
    expect(of(result, 'b')?.taken).toStrictEqual([
      { fromId: 'b', rations: 1 },
      { fromId: 'a', rations: 1 },
    ]);
    expect(of(result, 'b')?.intake.food).toBe('all');
    expect(result.missing.rations).toBe(0);
  });
});

describe('dayCost: the water', () => {
  it('has each one drink two full waterskins and no more', () => {
    const result = cost([diner('a', { fullWaterskins: 3 }), diner('b', { fullWaterskins: 2 })]);
    expect(of(result, 'a')?.waterskins).toBe(2);
    expect(of(result, 'b')?.waterskins).toBe(2);
    expect(of(result, 'a')?.intake.water).toBe('all');
    expect(result.missing.waterskins).toBe(0);
  });

  it('has nobody drink from a waterskin where there is water, and nobody lack any', () => {
    const result = cost([diner('a', { fullWaterskins: 2 }), diner('b')], { waterNear: true });
    expect(result.diners.map(({ waterskins }) => waterskins)).toStrictEqual([0, 0]);
    expect(result.diners.map(({ intake }) => intake.water)).toStrictEqual(['all', 'all']);
    expect(result.missing.waterskins).toBe(0);
  });
});

describe('dayCost: what happens to each', () => {
  it('leaves a fed creature as it was, with no save', () => {
    const result = cost([diner('a', { rations: 1, fullWaterskins: 2 })]);
    expect(of(result, 'a')).toStrictEqual({
      id: 'a',
      intake: { food: 'all', water: 'all' },
      taken: [{ fromId: 'a', rations: 1 }],
      waterskins: 2,
      save: null,
      ifPassed: rested,
      ifFailed: rested,
      fate: 'survives',
    });
  });

  it('applies a correction where there is food and water too, without spending anything', () => {
    const result = cost([diner('a', { rations: 1, fullWaterskins: 2 })], {
      foodHere: true,
      waterNear: true,
      corrections: { a: { food: 'half' } },
    });
    expect(of(result, 'a')?.intake).toStrictEqual({ food: 'half', water: 'all' });
    expect(of(result, 'a')?.taken).toStrictEqual([]);
  });
});

describe('dayCost: who would die', () => {
  const failing = { ...rested, exhaustion: 5 };

  it('survives when nothing takes it to level 6', () => {
    expect(of(cost([diner('a', { state: { ...failing, exhaustion: 4 } })]), 'a')?.fate).toBe(
      'survives',
    );
  });

  it('dies of thirst even if it would pass the save', () => {
    const result = cost([diner('a', { rations: 1 })], { corrections: { a: { food: 'little' } } });
    const thirsty = cost([diner('a', { rations: 1, state: failing })], {
      corrections: { a: { food: 'little' } },
    });
    expect(of(result, 'a')?.fate).toBe('survives');
    expect(of(thirsty, 'a')?.fate).toBe('dies');
  });

  it('dies only if it fails the save when only that takes it to level 6', () => {
    const result = cost([diner('a', { rations: 1, fullWaterskins: 2, state: failing })], {
      corrections: { a: { food: 'little' } },
    });
    expect(of(result, 'a')?.fate).toBe('diesIfSaveFails');
  });
});

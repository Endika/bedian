import { describe, expect, it } from 'vitest';
import type { Intake, NeedState, Share } from '../../../../src/domain/mechanics/NeedsPolicy';
import { srdNeeds } from '../../../../src/domain/mechanics/srd/srdNeeds';

const state = (overrides: Partial<NeedState> = {}): NeedState => ({
  exhaustion: 1,
  daysWithoutFood: 0,
  hungerLevels: 1,
  thirstLevels: 1,
  ...overrides,
});

const calm: Intake = { food: 'half', water: 'half' };
const fed: Intake = { food: 'all', water: 'all' };
const day = (intake: Partial<Intake>, from: Partial<NeedState> = {}, passed = true): NeedState =>
  srdNeeds.afterDay(state(from), { ...calm, ...intake }, passed);

describe('srdNeeds: what a day needs', () => {
  it('is a ration and two waterskins', () => {
    expect(srdNeeds.portionsPerDay).toBe(1);
    expect(srdNeeds.waterskinsPerDay).toBe(2);
  });

  it('is kept in the rations and the waterskin of the equipment', () => {
    expect(srdNeeds.rationItemId).toBe('rations');
    expect(srdNeeds.waterskinItemId).toBe('waterskin');
  });
});

describe('srdNeeds: the save the end of the day asks for', () => {
  it.each([
    [0, 3, 3],
    [1, 3, 1],
    [3, 0, -6],
    [6, -1, -13],
  ])('adds %i levels of exhaustion to a bonus of %i as %i', (exhaustion, bonus, modifier) => {
    expect(srdNeeds.saveModifier(state({ exhaustion }), bonus)).toBe(modifier);
  });
});

describe('srdNeeds: how much of it was had', () => {
  it.each<[number, number, Share]>([
    [1, 1, 'all'],
    [3, 1, 'all'],
    [2, 2, 'all'],
    [1, 2, 'half'],
    [2, 4, 'half'],
    [3, 4, 'half'],
    [1, 3, 'little'],
    [1, 4, 'little'],
    [0, 1, 'none'],
    [0, 2, 'none'],
  ])('has %i of %i as %s', (got, needed, share) => {
    expect(srdNeeds.shareOf(got, needed)).toBe(share);
  });
});

describe('srdNeeds: the save at the end of the day', () => {
  it('asks a Constitution save of DC 10 of whoever ate but less than half', () => {
    expect(srdNeeds.endOfDay(state(), { ...fed, food: 'little' })).toStrictEqual({
      abilityId: 'con',
      dc: 10,
    });
  });

  it.each<Share>(['all', 'half', 'none'])('asks nothing of whoever ate %s', (food) => {
    expect(srdNeeds.endOfDay(state(), { ...fed, food })).toBeNull();
  });

  it('asks nothing for the water, whatever it was', () => {
    for (const water of ['all', 'half', 'little', 'none'] as const) {
      expect(srdNeeds.endOfDay(state(), { food: 'all', water })).toBeNull();
    }
  });
});

describe('srdNeeds: the food at the end of the day', () => {
  it('forgets the days without food and frees the levels of hunger when it ate all it needed', () => {
    expect(day({ food: 'all' }, { daysWithoutFood: 3 })).toStrictEqual(state({ hungerLevels: 0 }));
  });

  it('forgets the days without food but keeps the levels of hunger when it ate half', () => {
    expect(day({ food: 'half' }, { daysWithoutFood: 3 })).toStrictEqual(state());
  });

  it('gives a level of exhaustion and of hunger to whoever ate little and failed the save', () => {
    expect(day({ food: 'little' }, {}, false)).toStrictEqual(
      state({ exhaustion: 2, hungerLevels: 2 }),
    );
  });

  it('gives nothing to whoever ate little and passed the save', () => {
    expect(day({ food: 'little' }, { daysWithoutFood: 3 }, true)).toStrictEqual(state());
  });

  it('counts a day without food and gives no level until the fifth', () => {
    expect(day({ food: 'none' })).toStrictEqual(state({ daysWithoutFood: 1 }));
    expect(day({ food: 'none' }, { daysWithoutFood: 3 })).toStrictEqual(
      state({ daysWithoutFood: 4 }),
    );
  });

  it('gives a level from the fifth day without food on, one each day', () => {
    expect(day({ food: 'none' }, { daysWithoutFood: 4 })).toStrictEqual(
      state({ exhaustion: 2, daysWithoutFood: 5, hungerLevels: 2 }),
    );
    expect(day({ food: 'none' }, { daysWithoutFood: 5 })).toStrictEqual(
      state({ exhaustion: 2, daysWithoutFood: 6, hungerLevels: 2 }),
    );
  });

  it('never asks the save of whoever ate nothing, whatever it says', () => {
    expect(day({ food: 'none' }, { daysWithoutFood: 0 }, false)).toStrictEqual(
      day({ food: 'none' }, { daysWithoutFood: 0 }, true),
    );
  });

  it.each<Share>(['all', 'half', 'none'])('does not look at the save of whoever ate %s', (food) => {
    expect(day({ food }, { daysWithoutFood: 0 }, false)).toStrictEqual(
      day({ food }, { daysWithoutFood: 0 }, true),
    );
  });
});

describe('srdNeeds: the water at the end of the day', () => {
  it('frees the levels of thirst when it drank all it needed', () => {
    expect(day({ water: 'all' })).toStrictEqual(state({ thirstLevels: 0 }));
  });

  it('keeps the levels of thirst when it drank half', () => {
    expect(day({ water: 'half' })).toStrictEqual(state());
  });

  it.each<Share>(['little', 'none'])(
    'gives a level of exhaustion and of thirst when it drank %s',
    (water) => {
      expect(day({ water })).toStrictEqual(state({ exhaustion: 2, thirstLevels: 2 }));
    },
  );

  it('adds the level of thirst to the one of hunger', () => {
    expect(day({ food: 'little', water: 'none' }, {}, false)).toStrictEqual(
      state({ exhaustion: 3, hungerLevels: 2, thirstLevels: 2 }),
    );
  });

  it('stops at the level that kills', () => {
    expect(day({ water: 'none' }, { exhaustion: 5 }).exhaustion).toBe(6);
    expect(day({ food: 'little', water: 'none' }, { exhaustion: 5 }, false).exhaustion).toBe(6);
    expect(day({ water: 'none' }, { exhaustion: 6 }).exhaustion).toBe(6);
  });
});

describe('srdNeeds: what a long rest can lift', () => {
  it('lifts the levels that hunger and thirst do not hold', () => {
    expect(
      srdNeeds.exhaustionAfterRest(state({ exhaustion: 3, hungerLevels: 1, thirstLevels: 1 }), 2),
    ).toBe(2);
    expect(
      srdNeeds.exhaustionAfterRest(state({ exhaustion: 3, hungerLevels: 0, thirstLevels: 0 }), 2),
    ).toBe(2);
  });

  it('holds back the levels of hunger and thirst', () => {
    expect(
      srdNeeds.exhaustionAfterRest(state({ exhaustion: 3, hungerLevels: 2, thirstLevels: 1 }), 2),
    ).toBe(3);
    expect(
      srdNeeds.exhaustionAfterRest(state({ exhaustion: 2, hungerLevels: 1, thirstLevels: 1 }), 1),
    ).toBe(2);
  });

  it('holds back no more levels than there are', () => {
    expect(
      srdNeeds.exhaustionAfterRest(state({ exhaustion: 1, hungerLevels: 2, thirstLevels: 2 }), 0),
    ).toBe(1);
  });

  it('lifts nothing it was not asked to', () => {
    expect(
      srdNeeds.exhaustionAfterRest(state({ exhaustion: 0, hungerLevels: 0, thirstLevels: 0 }), 0),
    ).toBe(0);
  });
});

describe('srdNeeds: when it kills', () => {
  it('kills at level 6 and not at 5', () => {
    expect(srdNeeds.isFatal(state({ exhaustion: 5 }))).toBe(false);
    expect(srdNeeds.isFatal(state({ exhaustion: 6 }))).toBe(true);
  });
});

describe('srdNeeds: the save of a night without a long rest', () => {
  it.each([
    [0, 10],
    [1, 15],
    [2, 20],
    [5, 35],
  ])('asks a Constitution save after %i nights in a row of DC %i', (before, dc) => {
    expect(srdNeeds.sleeplessSave(before)).toStrictEqual({ abilityId: 'con', dc });
  });

  it('adds a level of exhaustion when the save fails and nothing when it passes', () => {
    expect(srdNeeds.afterSleepless(2, true)).toBe(2);
    expect(srdNeeds.afterSleepless(2, false)).toBe(3);
    expect(srdNeeds.afterSleepless(0, false)).toBe(1);
  });

  it('never takes exhaustion over level 6', () => {
    expect(srdNeeds.afterSleepless(5, false)).toBe(6);
    expect(srdNeeds.afterSleepless(6, false)).toBe(6);
    expect(srdNeeds.afterSleepless(6, true)).toBe(6);
  });
});

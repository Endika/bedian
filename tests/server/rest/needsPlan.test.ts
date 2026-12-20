import { describe, expect, test } from 'vitest';
import type { DayCost, DinerCost, NeedState } from '../../../src/domain/mechanics/NeedsPolicy';
import type { Sleeper } from '../../../src/domain/mechanics/RestPolicy';
import { srdNeeds } from '../../../src/domain/mechanics/srd/srdNeeds';
import { srdRest } from '../../../src/domain/mechanics/srd/srdRest';
import {
  dayEnded,
  died,
  dinersOf,
  type Eater,
  fateOfNight,
  NO_WEAR,
  needsBody,
  needsLine,
  needsViewOf,
  rationsEaten,
  settle,
  sleeplessEnd,
  sleeplessLine,
  sleeplessModifier,
  slept,
  takesOf,
  wakesWith,
} from '../../../src/server/rest/needsPlan';

const state = (overrides: Partial<NeedState> = {}): NeedState => ({
  exhaustion: 2,
  daysWithoutFood: 0,
  hungerLevels: 0,
  thirstLevels: 0,
  ...overrides,
});

const cost = (overrides: Partial<DinerCost> = {}): DinerCost => ({
  id: 'ana',
  intake: { food: 'all', water: 'all' },
  taken: [],
  waterskins: 0,
  save: null,
  ifPassed: state(),
  ifFailed: state({ exhaustion: 3 }),
  fate: 'survives',
  ...overrides,
});

const sleeper = (overrides: Partial<Sleeper> = {}): Sleeper => ({
  status: 'up',
  hitPoints: 5,
  maxHitPoints: 20,
  temporaryHitPoints: 3,
  exhaustion: 2,
  hitDice: { '10': 3 },
  spentHitDice: {},
  constitutionModifier: 1,
  ...overrides,
});

describe('who eats', () => {
  const eater = (overrides: Partial<Eater> = {}): Eater => ({
    characterId: 'ana',
    placed: [{ boardId: 'a' }, { boardId: 'b' }],
    sleeper: { exhaustion: 3 },
    sheet: { items: { rations: 4, waterskin: 2, rope: 1 } },
    ...overrides,
  });

  test('is each one with its boards, how it stands, and what it carries', () => {
    const wear = new Map([
      ['ana', { daysWithoutFood: 2, hungerLevels: 1, thirstLevels: 1, emptyWaterskins: 1 }],
    ]);
    expect(dinersOf(srdNeeds, [eater()], wear)).toStrictEqual([
      {
        id: 'ana',
        boards: ['a', 'b'],
        state: { exhaustion: 3, daysWithoutFood: 2, hungerLevels: 1, thirstLevels: 1 },
        rations: 4,
        fullWaterskins: 1,
      },
    ]);
  });

  test('is fresh and carries nothing when it has no wear and nothing of the equipment', () => {
    expect(dinersOf(srdNeeds, [eater({ sheet: { items: {} } })], new Map())).toStrictEqual([
      {
        id: 'ana',
        boards: ['a', 'b'],
        state: { exhaustion: 3, daysWithoutFood: 0, hungerLevels: 0, thirstLevels: 0 },
        rations: 0,
        fullWaterskins: 0,
      },
    ]);
  });

  test('never has fewer than no full waterskins', () => {
    const wear = new Map([['ana', { ...NO_WEAR, emptyWaterskins: 5 }]]);
    expect(dinersOf(srdNeeds, [eater()], wear)[0]?.fullWaterskins).toBe(0);
  });
});

describe('what a person is told of what their character carries', () => {
  test('is the rations, the waterskins full and all, and the counters', () => {
    expect(
      needsViewOf(
        srdNeeds,
        { items: { rations: 3, waterskin: 2 } },
        { daysWithoutFood: 1, hungerLevels: 2, thirstLevels: 3, emptyWaterskins: 1 },
      ),
    ).toStrictEqual({
      rations: 3,
      waterskins: { full: 1, total: 2 },
      daysWithoutFood: 1,
      hungerLevels: 2,
      thirstLevels: 3,
    });
  });

  test('is nothing of everything for a character that has never been hungry', () => {
    expect(needsViewOf(srdNeeds, { items: {} }, undefined)).toStrictEqual({
      rations: 0,
      waterskins: { full: 0, total: 0 },
      daysWithoutFood: 0,
      hungerLevels: 0,
      thirstLevels: 0,
    });
  });
});

describe('how a day ends for one creature', () => {
  const asked = cost({
    save: { abilityId: 'con', dc: 10 },
    intake: { food: 'little', water: 'all' },
    waterskins: 2,
    ifPassed: state({ hungerLevels: 0 }),
    ifFailed: state({ exhaustion: 3, hungerLevels: 1, daysWithoutFood: 0 }),
  });

  test('is the state that passing the save leaves when the roll reaches the difficulty', () => {
    const done = settle(srdNeeds, asked, NO_WEAR, true, 10);
    expect(done.state).toBe(asked.ifPassed);
    expect(done.save).toStrictEqual({ total: 10, dc: 10 });
    expect(done.dies).toBe(false);
  });

  test('is the other one when it falls short', () => {
    const done = settle(srdNeeds, asked, NO_WEAR, true, 9);
    expect(done.state).toBe(asked.ifFailed);
    expect(done.save).toStrictEqual({ total: 9, dc: 10 });
  });

  test('has no save and the state of passing when the day asked none', () => {
    const done = settle(srdNeeds, cost(), NO_WEAR, true, null);
    expect(done.save).toBeNull();
    expect(done.state).toStrictEqual(state());
  });

  test('counts the days without food and the levels that hold the exhaustion', () => {
    const done = settle(srdNeeds, asked, NO_WEAR, true, 1);
    expect(done.wear).toStrictEqual({
      daysWithoutFood: 0,
      hungerLevels: 1,
      thirstLevels: 0,
      emptyWaterskins: 0,
    });
  });

  test('empties the waterskins it drank when the water is not near, and fills them when it is', () => {
    const before = { ...NO_WEAR, emptyWaterskins: 1 };
    expect(settle(srdNeeds, asked, before, false, 10).wear.emptyWaterskins).toBe(3);
    expect(settle(srdNeeds, asked, before, true, 10).wear.emptyWaterskins).toBe(0);
  });

  test('dies of what is left of it when that is fatal', () => {
    const fatal = cost({ ifPassed: state({ exhaustion: 6 }) });
    expect(settle(srdNeeds, fatal, NO_WEAR, true, null).dies).toBe(true);
  });
});

describe('what a day costs the group', () => {
  const day: DayCost = {
    diners: [
      cost({ id: 'ana', taken: [{ fromId: 'ana', rations: 1 }], fate: 'survives' }),
      cost({
        id: 'bruno',
        taken: [
          { fromId: 'ana', rations: 1 },
          { fromId: 'clara', rations: 1 },
        ],
        fate: 'diesIfSaveFails',
      }),
      cost({ id: 'clara', taken: [{ fromId: 'clara', rations: 1 }] }),
    ],
    missing: { rations: 0, waterskins: 0 },
  };

  test('takes the rations from whoever they were, each its own', () => {
    expect(takesOf(srdNeeds, day)).toStrictEqual(
      new Map([
        ['ana', { rations: 2 }],
        ['clara', { rations: 2 }],
      ]),
    );
  });

  test('takes nothing from the one who gave nothing', () => {
    expect(takesOf(srdNeeds, { ...day, diners: [cost({ taken: [] })] })).toStrictEqual(new Map());
  });

  test('adds the rations that were eaten', () => {
    expect(rationsEaten(day)).toBe(4);
    expect(rationsEaten({ ...day, diners: [] })).toBe(0);
  });

  test('says what the record says of the group', () => {
    expect(needsBody([day], { foodHere: false, waterNear: false })).toStrictEqual({ rations: 4 });
    expect(needsBody([day], { foodHere: true, waterNear: true })).toStrictEqual({
      rations: 4,
      food_here: true,
      water_near: true,
    });
    expect(needsBody([day], { foodHere: true, waterNear: false })).toStrictEqual({
      rations: 4,
      food_here: true,
    });
    expect(needsBody([day], { foodHere: false, waterNear: true })).toStrictEqual({
      rations: 4,
      water_near: true,
    });
  });

  test('adds the rations of every day of a journey', () => {
    const second = { ...day, diners: [cost({ taken: [{ fromId: 'ana', rations: 1 }] })] };
    expect(needsBody([day, second], { foodHere: false, waterNear: true })).toStrictEqual({
      rations: 5,
      water_near: true,
    });
    expect(needsBody([], { foodHere: false, waterNear: false })).toStrictEqual({ rations: 0 });
  });
});

describe('what it does to the one who sleeps', () => {
  const held = state({ exhaustion: 3, hungerLevels: 2 });

  test('goes to sleep with the exhaustion the day left', () => {
    expect(dayEnded(sleeper(), held)).toStrictEqual(sleeper({ exhaustion: 3 }));
  });

  test('wakes with the exhaustion that hunger holds and no less', () => {
    expect(slept(srdNeeds, held, sleeper({ exhaustion: 2 })).exhaustion).toBe(2);
    expect(slept(srdNeeds, state({ exhaustion: 3 }), sleeper({ exhaustion: 2 })).exhaustion).toBe(
      2,
    );
    expect(slept(srdNeeds, held, sleeper({ exhaustion: 3 })).exhaustion).toBe(3);
    expect(slept(srdNeeds, held, sleeper()).hitPoints).toBe(5);
  });

  test('does not wake when it died', () => {
    expect(died(sleeper(), state({ exhaustion: 6 }))).toStrictEqual(
      sleeper({ hitPoints: 0, temporaryHitPoints: 0, exhaustion: 6 }),
    );
  });

  test('is told, before it is made, what it will wake with', () => {
    expect(wakesWith(srdRest, srdNeeds, 'long', sleeper(), state({ exhaustion: 2 }))).toBe(1);
    expect(wakesWith(srdRest, srdNeeds, 'long', sleeper(), held)).toBe(2);
  });

  test('is told, before it is made, that it keeps its exhaustion when it does not sleep', () => {
    expect(wakesWith(srdRest, srdNeeds, 'sleepless', sleeper(), state({ exhaustion: 2 }))).toBe(2);
    expect(wakesWith(srdRest, srdNeeds, 'sleepless', sleeper(), held)).toBe(3);
  });
});

describe('what the line of the record says of a creature', () => {
  test('is what it ate and drank', () => {
    expect(
      needsLine(
        settle(srdNeeds, cost({ intake: { food: 'half', water: 'none' } }), NO_WEAR, true, null),
        false,
      ),
    ).toStrictEqual({ food: 'half', water: 'none' });
  });

  test('is also its save and its death', () => {
    const asked = cost({
      save: { abilityId: 'con', dc: 10 },
      ifFailed: state({ exhaustion: 6 }),
    });
    expect(needsLine(settle(srdNeeds, asked, NO_WEAR, true, 4), false)).toStrictEqual({
      food: 'all',
      water: 'all',
      save: { total: 4, dc: 10 },
      dies: true,
    });
  });

  test('is only its death when it is the line of a journey', () => {
    const asked = cost({
      save: { abilityId: 'con', dc: 10 },
      ifFailed: state({ exhaustion: 6 }),
    });
    expect(needsLine(settle(srdNeeds, asked, NO_WEAR, true, 4), true)).toStrictEqual({
      dies: true,
    });
    expect(needsLine(settle(srdNeeds, asked, NO_WEAR, true, 12), true)).toStrictEqual({});
  });
});

describe('what a night could do to somebody', () => {
  const hunger = (overrides: Partial<DinerCost> = {}) =>
    cost({ ifFailed: state({ exhaustion: 4 }), ...overrides });

  test('is what its day of food and water could do when it is bad', () => {
    expect(fateOfNight(srdNeeds, hunger({ fate: 'dies' }), 2)).toBe('dies');
    expect(fateOfNight(null, hunger({ fate: 'diesIfSaveFails' }), 2)).toBe('diesIfSaveFails');
  });

  test('is that it survives when nothing asks a save for the lack of sleep', () => {
    expect(fateOfNight(null, null, 6)).toBe('survives');
    expect(fateOfNight(null, hunger({ ifFailed: state({ exhaustion: 5 }) }), 0)).toBe('survives');
  });

  test('is that the save may kill when it could fail at level 5, and not at level 4', () => {
    expect(fateOfNight(srdNeeds, null, 5)).toBe('diesIfSaveFails');
    expect(fateOfNight(srdNeeds, null, 4)).toBe('survives');
  });

  test('looks at the worst that hunger and thirst could leave, not at what they leave if the save passes', () => {
    const asked = hunger({
      ifPassed: state({ exhaustion: 3 }),
      ifFailed: state({ exhaustion: 5 }),
    });
    expect(fateOfNight(srdNeeds, asked, 0)).toBe('diesIfSaveFails');
    expect(
      fateOfNight(
        srdNeeds,
        hunger({ ifPassed: state({ exhaustion: 5 }), ifFailed: state({ exhaustion: 4 }) }),
        5,
      ),
    ).toBe('survives');
  });
});

describe('how a night without sleep ends for one creature', () => {
  const save = { abilityId: 'con' as const, dc: 15 };

  test('adds the exhaustion to what its sheet adds to the roll', () => {
    expect(sleeplessModifier(srdNeeds, 0, 3)).toBe(3);
    expect(sleeplessModifier(srdNeeds, 2, 3)).toBe(-1);
  });

  test('passes the save when the total is the difficulty, and keeps its exhaustion', () => {
    expect(sleeplessEnd(srdNeeds, 2, save, 15)).toStrictEqual({
      save: { total: 15, dc: 15 },
      exhaustion: 2,
      dies: false,
    });
  });

  test('fails the save below the difficulty, and gets a level of exhaustion', () => {
    expect(sleeplessEnd(srdNeeds, 2, save, 14)).toStrictEqual({
      save: { total: 14, dc: 15 },
      exhaustion: 3,
      dies: false,
    });
  });

  test('dies of the level 6 it fails into, and not of level 5', () => {
    expect(sleeplessEnd(srdNeeds, 5, save, 1)).toMatchObject({ exhaustion: 6, dies: true });
    expect(sleeplessEnd(srdNeeds, 4, save, 1)).toMatchObject({ exhaustion: 5, dies: false });
  });

  test('says its roll and its death in the line of the record, and only its death for a journey', () => {
    const failed = sleeplessEnd(srdNeeds, 5, save, 1);
    expect(sleeplessLine(failed, false)).toStrictEqual({
      sleep_save: { total: 1, dc: 15 },
      dies: true,
    });
    expect(sleeplessLine(failed, true)).toStrictEqual({ dies: true });
    const passed = sleeplessEnd(srdNeeds, 5, save, 20);
    expect(sleeplessLine(passed, false)).toStrictEqual({ sleep_save: { total: 20, dc: 15 } });
    expect(sleeplessLine(passed, true)).toStrictEqual({});
  });
});

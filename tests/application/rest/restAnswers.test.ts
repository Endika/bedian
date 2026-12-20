import { describe, expect, test } from 'vitest';
import {
  dayFromJson,
  hitDiceFromJson,
  needsModeFromJson,
  previewFromJson,
  sleepSavesFromJson,
  spentFromJson,
} from '../../../src/application/rest/restAnswers';

const member = {
  characterId: 'c1',
  name: 'Ana',
  kind: 'rests',
  chosen: true,
  hitPoints: { from: 3, to: 12, max: 12 },
  temporaryHitPoints: { from: 2, to: 0 },
  exhaustion: { from: 2, to: 1 },
  dice: null,
};

const shortMember = {
  starts: true,
  dice: [
    { sides: 8, total: 3, left: 2 },
    { sides: 10, total: 5, left: 5 },
  ],
};

describe('the day', () => {
  test('is read, and what the answer says besides is ignored', () => {
    expect(dayFromJson({ day: 4, replayed: true })).toBe(4);
  });

  test.each([[{ day: 1.5 }], [{}], [null], ['4']])('is nothing in %j', (raw) => {
    expect(dayFromJson(raw)).toBeNull();
  });
});

describe('the preview', () => {
  test('reads each member, with what is not known as null', () => {
    const bare = {
      ...member,
      characterId: 'c2',
      kind: 'unreadable',
      chosen: false,
      hitPoints: null,
      temporaryHitPoints: null,
      exhaustion: null,
      dice: '1d4',
    };
    expect(previewFromJson({ day: 2, members: [member, bare], more: 1 })).toStrictEqual({
      day: 2,
      members: [
        { ...member, short: null },
        { ...bare, short: null },
      ],
      needs: null,
      sleep: null,
      journey: null,
    });
  });

  test('reads what a short rest is for each member, when the server says it', () => {
    expect(
      previewFromJson({ day: 2, members: [{ ...member, short: shortMember, extra: 1 }] }),
    ).toStrictEqual({
      day: 2,
      members: [{ ...member, short: shortMember }],
      needs: null,
      sleep: null,
      journey: null,
    });
  });

  test.each(['rests', 'wakes', 'refused', 'out', 'unreadable'])(
    'reads a member that %s',
    (kind) => {
      expect(previewFromJson({ day: 2, members: [{ ...member, kind }] })?.members[0]?.kind).toBe(
        kind,
      );
    },
  );

  test.each([
    [{ day: 2 }],
    [{ day: 2, members: [{ ...member, kind: 'sleeps' }] }],
    [{ day: 2, members: [{ ...member, kind: '' }] }],
    [{ day: 2, members: [{ ...member, chosen: 'yes' }] }],
    [{ day: 2, members: [{ ...member, hitPoints: { from: 1, to: 2 } }] }],
    [{ day: 2, members: [{ ...member, name: 3 }] }],
    [{ day: 2, members: [3] }],
    [{ day: 2, members: [{ ...member, short: 3 }] }],
    [{ day: 2, members: [{ ...member, short: { starts: 'yes', dice: [] } }] }],
    [{ day: 2, members: [{ ...member, short: { starts: true, dice: [{ sides: 8 }] } }] }],
    [null],
  ])('is nothing in %j', (raw) => {
    expect(previewFromJson(raw)).toBeNull();
  });
});

describe('the hit dice of a character', () => {
  const view = {
    characterId: 'c1',
    hitPoints: { current: 5, max: 12 },
    dice: [
      { sides: 8, total: 3, left: 2, roll: '1d8+2' },
      { sides: 10, total: 5, left: 0, roll: null },
    ],
    open: true,
  };

  test('are read, and what the answer says besides is ignored', () => {
    expect(hitDiceFromJson({ day: 4, short: { ...view, more: 1 } })).toStrictEqual({
      short: { ...view, needs: null },
    });
  });

  test('are none when the answer says none, whether it leaves them out or not', () => {
    expect(hitDiceFromJson({ day: 4 })).toStrictEqual({ short: null });
  });

  test.each([
    [{ day: 4, short: 3 }],
    [{ day: 4, short: { ...view, open: 'yes' } }],
    [{ day: 4, short: { ...view, hitPoints: { current: 5 } } }],
    [{ day: 4, short: { ...view, dice: [{ sides: 8, total: 3, left: 2 }] } }],
    [{ day: 4, short: { ...view, dice: [{ sides: 8, total: 3, left: 2, roll: 4 }] } }],
    [null],
  ])('are nothing in %j', (raw) => {
    expect(hitDiceFromJson(raw)).toBeNull();
  });
});

describe('a die that was spent', () => {
  test('says what it healed, if it says', () => {
    expect(spentFromJson({ healed: 6 })).toStrictEqual({ healed: 6 });
    expect(spentFromJson({ healed: 0 })).toStrictEqual({ healed: 0 });
    expect(spentFromJson({ replayed: true })).toStrictEqual({ healed: null });
  });

  test.each([[{ healed: 'a lot' }], [{ healed: 1.5 }], [null], ['6']])(
    'is nothing in %j',
    (raw) => {
      expect(spentFromJson(raw)).toBeNull();
    },
  );
});

describe('food and water in the preview', () => {
  const diner = {
    characterId: 'c1',
    food: 'little',
    water: 'all',
    rations: [{ fromId: 'c2', count: 1 }],
    waterskins: 2,
    save: { abilityId: 'con', dc: 10 },
    fate: 'diesIfSaveFails',
    exhaustion: { passed: 1, failed: 2 },
  };
  const counting = {
    mode: 'count',
    foodHere: false,
    waterNear: true,
    missing: { rations: 1, waterskins: 0 },
    diners: [diner],
  };
  const read = (needs: unknown) => previewFromJson({ day: 2, members: [], needs });

  test('says the table does not count them', () => {
    expect(read({ mode: 'off', more: 1 })?.needs).toStrictEqual({ mode: 'off' });
  });

  test('says what the day costs each one', () => {
    expect(read({ ...counting, more: 1 })?.needs).toStrictEqual(counting);
    expect(
      read({ ...counting, diners: [{ ...diner, save: null, fate: 'dies' }] })?.needs,
    ).toMatchObject({
      diners: [{ save: null, fate: 'dies' }],
    });
    expect(read({ ...counting, diners: [{ ...diner, fate: 'survives' }] })?.needs).toMatchObject({
      diners: [{ fate: 'survives' }],
    });
  });

  test.each([
    ['a mode it does not know', { mode: 'some' }],
    ['no foodHere', { ...counting, foodHere: undefined }],
    ['no waterNear', { ...counting, waterNear: 'yes' }],
    ['no missing', { ...counting, missing: { rations: 1 } }],
    ['no diners', { ...counting, diners: 3 }],
    ['a share it does not know', { ...counting, diners: [{ ...diner, food: 'lots' }] }],
    ['water it does not know', { ...counting, diners: [{ ...diner, water: 'lots' }] }],
    ['a fate it does not know', { ...counting, diners: [{ ...diner, fate: 'lives' }] }],
    ['rations that are not a list', { ...counting, diners: [{ ...diner, rations: 1 }] }],
    [
      'a ration with no count',
      { ...counting, diners: [{ ...diner, rations: [{ fromId: 'c2' }] }] },
    ],
    [
      'a save with no difficulty',
      { ...counting, diners: [{ ...diner, save: { abilityId: 'con' } }] },
    ],
    ['no exhaustion', { ...counting, diners: [{ ...diner, exhaustion: { passed: 1 } }] }],
    ['waterskins that are not whole', { ...counting, diners: [{ ...diner, waterskins: 1.5 }] }],
  ])('is nothing with %s', (_, needs) => {
    expect(read(needs)).toBeNull();
  });
});

describe('the journey of the preview', () => {
  const journey = {
    asked: 5,
    days: 3,
    stop: { day: 4, characterIds: ['c2'] },
    rations: [{ fromId: 'c1', count: 3 }],
    missing: { rations: 1, waterskins: 2, from: 5 },
    tired: [{ characterId: 'c2', exhaustion: 2 }],
  };
  const read = (value: unknown) => previewFromJson({ day: 2, members: [], journey: value });

  test('is read, with what the server may say more of left out', () => {
    expect(read({ ...journey, more: 1 })?.journey).toStrictEqual(journey);
    expect(
      read({ ...journey, stop: null, missing: { ...journey.missing, from: null } })?.journey,
    ).toMatchObject({ stop: null, missing: { from: null } });
  });

  test('is none for a server that does not say it', () => {
    expect(previewFromJson({ day: 2, members: [] })?.journey).toBeNull();
  });

  test.each([
    ['no days asked', { ...journey, asked: 'x' }],
    ['no days closed', { ...journey, days: undefined }],
    ['a stop with no day', { ...journey, stop: { characterIds: [] } }],
    ['a stop with no people', { ...journey, stop: { day: 4 } }],
    ['rations that are not a list', { ...journey, rations: 3 }],
    ['a ration with no giver', { ...journey, rations: [{ count: 1 }] }],
    ['a ration with no count', { ...journey, rations: [{ fromId: 'c1' }] }],
    ['no lack', { ...journey, missing: { rations: 1, waterskins: 2 } }],
    [
      'a lack of rations that is not whole',
      { ...journey, missing: { ...journey.missing, rations: 'x' } },
    ],
    [
      'a lack of waterskins that is not whole',
      { ...journey, missing: { ...journey.missing, waterskins: 'x' } },
    ],
    ['tired that are not a list', { ...journey, tired: 3 }],
    ['a tired with no person', { ...journey, tired: [{ exhaustion: 1 }] }],
    ['a tired with no level', { ...journey, tired: [{ characterId: 'c2' }] }],
  ])('is nothing with %s', (_, bad) => {
    expect(read(bad)).toBeNull();
  });
});

describe('food and water in the view of a character', () => {
  const view = {
    characterId: 'c1',
    hitPoints: { current: 5, max: 12 },
    dice: [],
    open: false,
  };
  const needs = {
    rations: 3,
    waterskins: { full: 1, total: 2 },
    daysWithoutFood: 2,
    hungerLevels: 1,
    thirstLevels: 0,
  };

  test('are read when the server says them', () => {
    expect(hitDiceFromJson({ day: 1, short: { ...view, needs } })).toStrictEqual({
      short: { ...view, needs },
    });
  });

  test.each([
    ['rations that are not whole', { ...needs, rations: 'x' }],
    ['no waterskins', { ...needs, waterskins: { full: 1 } }],
    ['no days', { ...needs, daysWithoutFood: undefined }],
    ['no hunger', { ...needs, hungerLevels: undefined }],
    ['no thirst', { ...needs, thirstLevels: undefined }],
  ])('are nothing with %s', (_, bad) => {
    expect(hitDiceFromJson({ day: 1, short: { ...view, needs: bad } })).toBeNull();
  });
});

describe('the mode of food and water', () => {
  test('is read', () => {
    expect(needsModeFromJson({ mode: 'count' })).toBe('count');
    expect(needsModeFromJson({ mode: 'off' })).toBe('off');
  });

  test.each([[{ mode: 'on' }], [{}], [null]])('is nothing in %j', (raw) => {
    expect(needsModeFromJson(raw)).toBeNull();
  });
});

describe('the preview of the nights without sleep', () => {
  const read = (sleep: unknown) => previewFromJson({ day: 2, members: [], sleep })?.sleep;

  test('is read when the table does not ask the save', () => {
    expect(read({ on: false, more: 1 })).toStrictEqual({ on: false });
  });

  test('is read with each character, its save and what the night could do to it', () => {
    expect(
      read({
        on: true,
        diners: [
          { characterId: 'c1', save: { abilityId: 'con', dc: 15 }, fate: 'survives' },
          { characterId: 'c2', save: null, fate: 'diesIfSaveFails' },
          { characterId: 'c3', save: null, fate: 'dies' },
        ],
      }),
    ).toStrictEqual({
      on: true,
      diners: [
        { characterId: 'c1', save: { abilityId: 'con', dc: 15 }, fate: 'survives' },
        { characterId: 'c2', save: null, fate: 'diesIfSaveFails' },
        { characterId: 'c3', save: null, fate: 'dies' },
      ],
    });
  });

  test('is null when the server does not say it', () => {
    expect(read(undefined)).toBeNull();
  });

  test.each([
    [{ on: 'yes' }],
    [{ on: true }],
    [{ on: true, diners: [{ characterId: 'c1', save: null, fate: 'maybe' }] }],
    [{ on: true, diners: [{ characterId: 'c1', save: { abilityId: 'con' }, fate: 'dies' }] }],
  ])('makes the whole preview unreadable for %j', (sleep) => {
    expect(previewFromJson({ day: 2, members: [], sleep })).toBeNull();
  });
});

describe('the save of the nights without sleep', () => {
  test('is read', () => {
    expect(sleepSavesFromJson({ on: true })).toBe(true);
    expect(sleepSavesFromJson({ on: false })).toBe(false);
  });

  test.each([[{ on: 'true' }], [{}], [null]])('is nothing in %j', (raw) => {
    expect(sleepSavesFromJson(raw)).toBeNull();
  });
});

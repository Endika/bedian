import { describe, expect, test } from 'vitest';
import {
  dayFromJson,
  hitDiceFromJson,
  needsModeFromJson,
  previewFromJson,
  sleepSavesFromJson,
  spentFromJson,
} from '../../../src/application/rest/restAnswers';
import { tolerated } from '../../domain/shared/tolerated';

const change = { from: 3, to: 12 };
const night = { characterId: 'c1', save: { abilityId: 'con', dc: 10 }, fate: 'diesIfSaveFails' };
const diner = {
  ...night,
  food: 'half',
  water: 'none',
  rations: [{ fromId: 'c2', count: 1 }],
  waterskins: 1,
  exhaustion: { passed: 0, failed: 1 },
};
const member = {
  characterId: 'c1',
  name: 'Ana',
  kind: 'rests',
  chosen: true,
  hitPoints: { ...change, max: 12 },
  temporaryHitPoints: change,
  exhaustion: change,
  dice: '1d8',
  short: { starts: true, dice: [{ sides: 8, total: 3, left: 2 }] },
};
const needs = {
  mode: 'count',
  foodHere: false,
  waterNear: true,
  missing: { rations: 1, waterskins: 0 },
  diners: [diner],
};
const journey = {
  asked: 5,
  days: 3,
  stop: { day: 7, characterIds: ['c1'] },
  rations: [{ fromId: 'c1', count: 3 }],
  missing: { rations: 2, waterskins: 1, from: 6 },
  tired: [{ characterId: 'c1', exhaustion: 2 }],
};
const preview = {
  day: 4,
  members: [member],
  needs,
  sleep: { on: true, diners: [night] },
  journey,
};

describe('the preview of a rest', () => {
  test('is read whole, and an older server may leave out what it does not know', () => {
    expect(previewFromJson({ ...preview, more: 1 })).toStrictEqual(preview);
    expect(tolerated(previewFromJson, preview)).toStrictEqual([
      'members.0.short?',
      'needs?',
      'sleep?',
      'journey?',
    ]);
    const { short: _short, ...before } = member;
    expect(previewFromJson({ day: 4, members: [before] })).toStrictEqual({
      day: 4,
      members: [{ ...member, short: null }],
      needs: null,
      sleep: null,
      journey: null,
    });
  });

  test('says nothing of what a character has not, or a table does not count', () => {
    const none = { hitPoints: null, temporaryHitPoints: null, exhaustion: null, dice: null };
    const read = {
      ...preview,
      members: [{ ...member, ...none }],
      needs: { ...needs, diners: [{ ...diner, save: null }] },
      sleep: { on: true, diners: [{ ...night, save: null }] },
      journey: { ...journey, stop: null, missing: { ...journey.missing, from: null } },
    };
    expect(previewFromJson(read)).toStrictEqual(read);
    const off = { ...preview, needs: { mode: 'off' }, sleep: { on: false } };
    expect(previewFromJson({ ...off, sleep: { on: false, diners: 1 } })).toStrictEqual(off);
  });

  test('takes every kind of member, share and fate', () => {
    for (const kind of ['rests', 'wakes', 'refused', 'out', 'unreadable']) {
      expect(previewFromJson({ day: 4, members: [{ ...member, kind }] })).not.toBeNull();
    }
    const eating = (over: object) =>
      previewFromJson({ ...preview, needs: { ...needs, diners: [{ ...diner, ...over }] } });
    for (const share of ['all', 'half', 'little', 'none']) {
      expect(eating({ food: share, water: share })).not.toBeNull();
    }
    for (const fate of ['survives', 'dies']) expect(eating({ fate })).not.toBeNull();
    expect(eating({ fate: 'sleeps' })).toBeNull();
  });
});

describe('the other answers of a rest', () => {
  test('read what they are asked for, whatever else they say', () => {
    expect(dayFromJson({ day: 4, replayed: true })).toBe(4);
    for (const mode of ['off', 'count']) expect(needsModeFromJson({ mode, x: 1 })).toBe(mode);
    for (const on of [true, false]) expect(sleepSavesFromJson({ on, x: 1 })).toBe(on);
    expect(spentFromJson({ healed: 7, x: 1 })).toStrictEqual({ healed: 7 });
    expect(spentFromJson({})).toStrictEqual({ healed: null });
    expect([
      tolerated(dayFromJson, { day: 4 }),
      tolerated(needsModeFromJson, { mode: 'off' }),
      tolerated(sleepSavesFromJson, { on: true }),
      tolerated(spentFromJson, { healed: 7 }),
    ]).toStrictEqual([[], [], [], ['healed?']]);
  });

  test('tell a person the hit dice of their character, and what it carries when that is counted', () => {
    const short = {
      characterId: 'c1',
      hitPoints: { current: 5, max: 12 },
      dice: [{ sides: 8, total: 3, left: 2, roll: '1d8+2' }],
      open: true,
      needs: {
        rations: 3,
        waterskins: { full: 1, total: 2 },
        daysWithoutFood: 0,
        hungerLevels: 0,
        thirstLevels: 1,
      },
    };
    expect(hitDiceFromJson({ day: 4, short })).toStrictEqual({ short });
    expect(tolerated(hitDiceFromJson, { short })).toStrictEqual(['short?', 'short.needs?']);
    expect(hitDiceFromJson({ day: 4 })).toStrictEqual({ short: null });
    const { needs: _needs, ...bare } = { ...short, dice: [{ ...short.dice[0], roll: null }] };
    expect(hitDiceFromJson({ short: bare })).toStrictEqual({ short: { ...bare, needs: null } });
  });
});

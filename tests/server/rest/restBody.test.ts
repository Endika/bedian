import { describe, expect, test } from 'vitest';
import { MAX_DAY, MAX_JOURNEY_DAYS } from '../../../src/domain/mechanics/RestPolicy';
import {
  MAX_BODY_BYTES,
  MAX_RESTERS,
  parseApplyBody,
  parseNeedsBody,
  parsePreviewBody,
  parseSleepBody,
  parseSpendBody,
  parseViewBody,
} from '../../../src/server/rest/restBody';
import { slipsThrough } from '../slipsThrough';

const sent = (n: number) => `A0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const id = (n: number) => sent(n).toLowerCase();
const many = (count: number) => Array.from({ length: count }, (_, n) => id(n));
const asked = { campaignId: sent(1) };
const campaign = { campaignId: id(1) };

const usual = {
  ...campaign,
  characterIds: null,
  surroundings: { foodHere: false, waterNear: true, corrections: {} },
  kind: 'long',
  days: 1,
};

describe('the body of a preview', () => {
  test('is a long rest of one night for whoever can, unless it says otherwise', () => {
    expect(parsePreviewBody({ ...asked, day: 4 })).toStrictEqual(usual);
    expect(parsePreviewBody({ ...asked, characterIds: null })).toStrictEqual(usual);
  });

  test('says who rests, how long and what there is around', () => {
    const corrections = { [sent(2)]: { food: 'half', water: 'none' }, [sent(3)]: { food: 'all' } };
    expect(
      parsePreviewBody({
        ...asked,
        characterIds: [sent(2), sent(3)],
        foodHere: true,
        waterNear: false,
        corrections: { ...corrections, [sent(4)]: { water: 'little' } },
        days: MAX_JOURNEY_DAYS,
      }),
    ).toStrictEqual({
      ...usual,
      characterIds: [id(2), id(3)],
      surroundings: {
        foodHere: true,
        waterNear: false,
        corrections: {
          [id(2)]: { food: 'half', water: 'none' },
          [id(3)]: { food: 'all' },
          [id(4)]: { water: 'little' },
        },
      },
      days: MAX_JOURNEY_DAYS,
    });
    for (const kind of ['long', 'short', 'sleepless']) {
      expect(parsePreviewBody({ ...asked, kind })?.kind).toBe(kind);
    }
    expect(parsePreviewBody({ ...asked, kind: 'sleepless', days: 2 })?.kind).toBe('sleepless');
  });

  test('takes as many as a table has, within the size of a body', () => {
    const corrections = (count: number) => Object.fromEntries(many(count).map((who) => [who, {}]));
    const full = {
      ...asked,
      characterIds: many(MAX_RESTERS),
      corrections: corrections(MAX_RESTERS),
    };
    expect(parsePreviewBody(full)).not.toBeNull();
    expect(JSON.stringify({ ...full, corrections: {} }).length).toBeLessThan(MAX_BODY_BYTES);
    expect(parsePreviewBody({ ...asked, characterIds: many(1) })).not.toBeNull();
    expect(
      slipsThrough(parsePreviewBody, asked, {
        campaignId: ['x'],
        characterIds: [[], many(MAX_RESTERS + 1), [sent(2), id(2)], ['x']],
        foodHere: ['yes', null],
        waterNear: ['yes', null],
        corrections: [
          corrections(MAX_RESTERS + 1),
          { x: {} },
          { [id(2)]: { food: 'some' } },
          { [id(2)]: { water: 'some' } },
          { [id(2)]: null },
          null,
        ],
        kind: ['nap', null],
        days: [0, MAX_JOURNEY_DAYS + 1, null],
      }),
    ).toStrictEqual([]);
    expect(parsePreviewBody({ ...asked, kind: 'short', days: 2 })).toBeNull();
  });
});

describe('the body of an apply', () => {
  const attempt = { ...asked, requestKey: sent(9), day: 4 };
  const read = { ...usual, requestKey: id(9), day: 4 };

  test('is a preview with the attempt and the day the person saw', () => {
    expect(parseApplyBody({ ...attempt, extra: 1 })).toStrictEqual({
      ...read,
      interrupted: false,
      confirmDeaths: false,
    });
    expect(parseApplyBody({ ...attempt, interrupted: true, confirmDeaths: true })).toStrictEqual({
      ...read,
      interrupted: true,
      confirmDeaths: true,
    });
    for (const day of [1, MAX_DAY]) expect(parseApplyBody({ ...attempt, day })?.day).toBe(day);
    expect(
      slipsThrough(parseApplyBody, attempt, {
        requestKey: ['x', undefined],
        day: [0, MAX_DAY + 1, undefined],
        interrupted: ['yes'],
        confirmDeaths: ['yes'],
      }),
    ).toStrictEqual([]);
  });

  test('is only interrupted when it is a single night with sleep', () => {
    expect(parseApplyBody({ ...attempt, interrupted: true, kind: 'short' })).not.toBeNull();
    expect(parseApplyBody({ ...attempt, days: 2 })).not.toBeNull();
    for (const over of [{ days: 2 }, { kind: 'sleepless' }]) {
      expect(parseApplyBody({ ...attempt, interrupted: true, ...over })).toBeNull();
    }
    expect(parseApplyBody({ ...attempt, kind: 'short', days: 2 })).toBeNull();
  });
});

describe('the other bodies of a rest', () => {
  test('read what they carry and nothing else', () => {
    expect(parseViewBody({ ...asked, x: 1 })).toStrictEqual({ ...campaign, characterId: null });
    expect(parseViewBody({ ...asked, characterId: sent(2) })?.characterId).toBe(id(2));
    for (const mode of ['off', 'count']) {
      expect(parseNeedsBody({ ...asked, mode, x: 1 })).toStrictEqual({ ...campaign, mode });
    }
    expect(parseSleepBody({ ...asked, on: false, x: 1 })).toStrictEqual({ ...campaign, on: false });
    const spend = { ...asked, characterId: sent(2), requestKey: sent(9), sides: 2 };
    expect(parseSpendBody({ ...spend, x: 1 })).toStrictEqual({
      ...campaign,
      characterId: id(2),
      requestKey: id(9),
      sides: 2,
    });
    expect(parseSpendBody({ ...spend, sides: 100 })?.sides).toBe(100);
    expect([
      slipsThrough(parseViewBody, asked, { campaignId: ['x'], characterId: ['x', null] }),
      slipsThrough(parseNeedsBody, { ...asked, mode: 'off' }, { campaignId: ['x'], mode: ['on'] }),
      slipsThrough(parseSleepBody, { ...asked, on: true }, { campaignId: ['x'], on: ['yes'] }),
      slipsThrough(parseSpendBody, spend, {
        campaignId: ['x'],
        characterId: ['x'],
        requestKey: ['x'],
        sides: [1, 101],
      }),
    ]).toStrictEqual([[], [], [], []]);
  });
});

test('a request that names as many characters as a table may fits in what is read', () => {
  const body = {
    campaignId: id(1),
    requestKey: id(9),
    day: 100000,
    kind: 'short',
    interrupted: false,
    characterIds: Array.from({ length: MAX_RESTERS }, (_, n) => id(n)),
  };
  expect(parseApplyBody(body)).not.toBeNull();
  expect(JSON.stringify(body).length).toBeLessThan(MAX_BODY_BYTES);
});

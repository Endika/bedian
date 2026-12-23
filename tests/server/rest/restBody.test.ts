import { describe, expect, test } from 'vitest';
import { MAX_JOURNEY_DAYS } from '../../../src/domain/mechanics/RestPolicy';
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

const CAMPAIGN = 'C0000000-0000-4000-8000-000000000001';
const KEY = 'E0000000-0000-4000-8000-000000000001';
const id = (n: number) => `a0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

describe('the body of a view request', () => {
  test('is the campaign, in lower case', () => {
    expect(parseViewBody({ campaignId: CAMPAIGN })).toStrictEqual({
      campaignId: CAMPAIGN.toLowerCase(),
      characterId: null,
    });
  });

  test('may ask about a character, in lower case', () => {
    expect(parseViewBody({ campaignId: CAMPAIGN, characterId: id(1).toUpperCase() })).toStrictEqual(
      { campaignId: CAMPAIGN.toLowerCase(), characterId: id(1) },
    );
  });

  test.each([
    null,
    'x',
    [],
    {},
    { campaignId: 'nope' },
    { campaignId: 7 },
    { campaignId: CAMPAIGN, characterId: 'nope' },
    { campaignId: CAMPAIGN, characterId: null },
  ])('refuses %j', (body) => {
    expect(parseViewBody(body)).toBeNull();
  });
});

describe('the body of a preview request', () => {
  test('leaves who rests to the server when it names nobody', () => {
    expect(parsePreviewBody({ campaignId: CAMPAIGN })).toStrictEqual({
      campaignId: CAMPAIGN.toLowerCase(),
      characterIds: null,
      surroundings: { foodHere: false, waterNear: true, corrections: {} },
      kind: 'long',
      days: 1,
    });
  });

  test('names who rests, each once, in lower case', () => {
    expect(
      parsePreviewBody({ campaignId: CAMPAIGN, characterIds: [id(1).toUpperCase(), id(2)] }),
    ).toMatchObject({ campaignId: CAMPAIGN.toLowerCase(), characterIds: [id(1), id(2)] });
  });

  test('says whether there is food here and water near', () => {
    expect(
      parsePreviewBody({ campaignId: CAMPAIGN, foodHere: true, waterNear: false })?.surroundings,
    ).toStrictEqual({ foodHere: true, waterNear: false, corrections: {} });
    expect(
      parsePreviewBody({ campaignId: CAMPAIGN, foodHere: false, waterNear: true })?.surroundings,
    ).toMatchObject({ foodHere: false, waterNear: true });
  });

  test('says what somebody really got, by id in lower case, as much as it says', () => {
    expect(
      parsePreviewBody({
        campaignId: CAMPAIGN,
        corrections: {
          [id(1).toUpperCase()]: { food: 'half' },
          [id(2)]: { water: 'none', food: 'all' },
          [id(3)]: {},
        },
      })?.surroundings.corrections,
    ).toStrictEqual({
      [id(1)]: { food: 'half' },
      [id(2)]: { water: 'none', food: 'all' },
      [id(3)]: {},
    });
  });

  test('takes every share', () => {
    for (const share of ['all', 'half', 'little', 'none']) {
      expect(
        parsePreviewBody({ campaignId: CAMPAIGN, corrections: { [id(1)]: { food: share } } })
          ?.surroundings.corrections,
      ).toStrictEqual({ [id(1)]: { food: share } });
    }
  });

  test('corrects as many as a table has and no more', () => {
    const many = (count: number) =>
      Object.fromEntries(Array.from({ length: count }, (_, n) => [id(n + 1), { food: 'all' }]));
    expect(
      parsePreviewBody({ campaignId: CAMPAIGN, corrections: many(MAX_RESTERS) }),
    ).not.toBeNull();
    expect(
      parsePreviewBody({ campaignId: CAMPAIGN, corrections: many(MAX_RESTERS + 1) }),
    ).toBeNull();
  });

  test('holds as many as a table has and no more', () => {
    const many = (count: number) => Array.from({ length: count }, (_, n) => id(n + 1));
    expect(
      parsePreviewBody({ campaignId: CAMPAIGN, characterIds: many(MAX_RESTERS) }),
    ).not.toBeNull();
    expect(
      parsePreviewBody({ campaignId: CAMPAIGN, characterIds: many(MAX_RESTERS + 1) }),
    ).toBeNull();
    expect(parsePreviewBody({ campaignId: CAMPAIGN, characterIds: many(1) })).not.toBeNull();
  });

  test('is a night of long rest unless it says otherwise, and says the days of a journey', () => {
    expect(parsePreviewBody({ campaignId: CAMPAIGN })).toMatchObject({ kind: 'long', days: 1 });
    expect(parsePreviewBody({ campaignId: CAMPAIGN, kind: 'sleepless', days: 3 })).toMatchObject({
      kind: 'sleepless',
      days: 3,
    });
    expect(parsePreviewBody({ campaignId: CAMPAIGN, kind: 'short' })).toMatchObject({
      kind: 'short',
      days: 1,
    });
    expect(parsePreviewBody({ campaignId: CAMPAIGN, kind: 'short', days: 2 })).toBeNull();
    expect(parsePreviewBody({ campaignId: CAMPAIGN, kind: 'nap' })).toBeNull();
    expect(parsePreviewBody({ campaignId: CAMPAIGN, kind: null })).toBeNull();
  });

  test.each([
    null,
    {},
    { campaignId: 'nope' },
    { campaignId: CAMPAIGN, characterIds: [] },
    { campaignId: CAMPAIGN, characterIds: 'x' },
    { campaignId: CAMPAIGN, characterIds: [7] },
    { campaignId: CAMPAIGN, characterIds: [id(1), 7] },
    { campaignId: CAMPAIGN, characterIds: [id(1), id(2), 'nope'] },
    { campaignId: CAMPAIGN, characterIds: [id(1), id(1)] },
    { campaignId: CAMPAIGN, characterIds: [id(1), id(1).toUpperCase()] },
    { campaignId: CAMPAIGN, characterIds: null },
    { campaignId: CAMPAIGN, foodHere: 'yes' },
    { campaignId: CAMPAIGN, foodHere: null },
    { campaignId: CAMPAIGN, waterNear: 1 },
    { campaignId: CAMPAIGN, waterNear: null },
    { campaignId: CAMPAIGN, corrections: [] },
    { campaignId: CAMPAIGN, corrections: null },
    { campaignId: CAMPAIGN, corrections: { nope: { food: 'all' } } },
    { campaignId: CAMPAIGN, corrections: { [id(1)]: 'all' } },
    { campaignId: CAMPAIGN, corrections: { [id(1)]: null } },
    { campaignId: CAMPAIGN, corrections: { [id(1)]: { food: 'lots' } } },
    { campaignId: CAMPAIGN, corrections: { [id(1)]: { water: 'lots' } } },
    { campaignId: CAMPAIGN, corrections: { [id(1)]: { food: null } } },
    { campaignId: CAMPAIGN, corrections: { [id(1)]: { water: null } } },
  ])('refuses %j', (body) => {
    expect(parsePreviewBody(body)).toBeNull();
  });
});

describe('the body of an apply request', () => {
  const body = { campaignId: CAMPAIGN, requestKey: KEY, day: 4 };

  test('is the preview with the key of the attempt and the day the person saw', () => {
    expect(parseApplyBody({ ...body, characterIds: [id(1)] })).toStrictEqual({
      campaignId: CAMPAIGN.toLowerCase(),
      characterIds: [id(1)],
      requestKey: KEY.toLowerCase(),
      day: 4,
      kind: 'long',
      days: 1,
      interrupted: false,
      confirmDeaths: false,
      surroundings: { foodHere: false, waterNear: true, corrections: {} },
    });
    expect(parseApplyBody(body)?.characterIds).toBeNull();
  });

  test('is a long rest that nothing interrupts unless it says otherwise', () => {
    expect(parseApplyBody(body)).toMatchObject({ kind: 'long', interrupted: false });
    expect(parseApplyBody({ ...body, kind: 'short', interrupted: true })).toMatchObject({
      kind: 'short',
      interrupted: true,
    });
    expect(parseApplyBody({ ...body, kind: 'long', interrupted: false })).toMatchObject({
      kind: 'long',
      interrupted: false,
    });
  });

  test('is a journey of the days it says, from one to the most there are', () => {
    expect(parseApplyBody(body)?.days).toBe(1);
    expect(parseApplyBody({ ...body, days: 1 })?.days).toBe(1);
    expect(parseApplyBody({ ...body, days: MAX_JOURNEY_DAYS })?.days).toBe(30);
    expect(parseApplyBody({ ...body, days: 2, kind: 'long' })).toMatchObject({
      days: 2,
      kind: 'long',
    });
    expect(parseApplyBody({ ...body, days: 2, kind: 'sleepless' })).toMatchObject({
      days: 2,
      kind: 'sleepless',
    });
  });

  test('is a night without sleep when it says so, which nothing interrupts', () => {
    expect(parseApplyBody({ ...body, kind: 'sleepless' })).toMatchObject({
      kind: 'sleepless',
      interrupted: false,
    });
    expect(parseApplyBody({ ...body, kind: 'sleepless', interrupted: true })).toBeNull();
  });

  test('is not interrupted when it is a journey, but a single night may be', () => {
    expect(parseApplyBody({ ...body, days: 2, interrupted: true })).toBeNull();
    expect(parseApplyBody({ ...body, days: 1, interrupted: true })?.interrupted).toBe(true);
  });

  test.each([0, -1, 31, 1.5, '2', null, Number.NaN])('refuses %j days', (days) => {
    expect(parseApplyBody({ ...body, days })).toBeNull();
    expect(parsePreviewBody({ campaignId: CAMPAIGN, days })).toBeNull();
  });

  test('says whether the game master accepts that somebody dies', () => {
    expect(parseApplyBody({ ...body, confirmDeaths: true })?.confirmDeaths).toBe(true);
    expect(parseApplyBody({ ...body, confirmDeaths: false })?.confirmDeaths).toBe(false);
  });

  test('carries what the game master says of the day', () => {
    expect(parseApplyBody({ ...body, foodHere: true })?.surroundings.foodHere).toBe(true);
  });

  test('reads nothing else', () => {
    expect(
      Object.keys(parseApplyBody({ ...body, hitPoints: 99, dice: '9d9' }) ?? {}).sort(),
    ).toStrictEqual([
      'campaignId',
      'characterIds',
      'confirmDeaths',
      'day',
      'days',
      'interrupted',
      'kind',
      'requestKey',
      'surroundings',
    ]);
  });

  test.each([1, 100000])('takes day %i', (day) => {
    expect(parseApplyBody({ ...body, day })?.day).toBe(day);
  });

  test.each([0, -1, 100001, 1.5, '4', null, undefined, Number.NaN])('refuses day %j', (day) => {
    expect(parseApplyBody({ ...body, day })).toBeNull();
  });

  test.each([
    null,
    'x',
    { ...body, requestKey: 'nope' },
    { ...body, requestKey: undefined },
    { ...body, characterIds: [] },
    { ...body, campaignId: 'nope' },
    { ...body, kind: 'nap' },
    { ...body, kind: null },
    { ...body, interrupted: 'yes' },
    { ...body, interrupted: null },
    { ...body, interrupted: 1 },
    { ...body, confirmDeaths: 'yes' },
    { ...body, confirmDeaths: null },
    { ...body, foodHere: 'yes' },
  ])('refuses %j', (bad) => {
    expect(parseApplyBody(bad)).toBeNull();
  });
});

describe('the body of a spend request', () => {
  const body = { campaignId: CAMPAIGN, characterId: id(1), requestKey: KEY, sides: 8 };

  test('is the character, the die and the key, in lower case', () => {
    expect(parseSpendBody({ ...body, characterId: id(1).toUpperCase() })).toStrictEqual({
      campaignId: CAMPAIGN.toLowerCase(),
      characterId: id(1),
      requestKey: KEY.toLowerCase(),
      sides: 8,
    });
  });

  test('reads nothing else', () => {
    expect(
      Object.keys(parseSpendBody({ ...body, hitPoints: 99, dice: '9d9' }) ?? {}).sort(),
    ).toStrictEqual(['campaignId', 'characterId', 'requestKey', 'sides']);
  });

  test.each([2, 100])('takes a die of %i sides', (sides) => {
    expect(parseSpendBody({ ...body, sides })?.sides).toBe(sides);
  });

  test.each([1, 0, -8, 101, 8.5, '8', null, undefined, Number.NaN])('refuses %j sides', (sides) => {
    expect(parseSpendBody({ ...body, sides })).toBeNull();
  });

  test.each([
    null,
    'x',
    { ...body, campaignId: 'nope' },
    { ...body, characterId: 'nope' },
    { ...body, characterId: undefined },
    { ...body, requestKey: 'nope' },
    { ...body, requestKey: undefined },
  ])('refuses %j', (bad) => {
    expect(parseSpendBody(bad)).toBeNull();
  });
});

describe('the body of a request to count food and water', () => {
  test.each(['off', 'count'])('is the campaign, in lower case, and %s', (mode) => {
    expect(parseNeedsBody({ campaignId: CAMPAIGN, mode })).toStrictEqual({
      campaignId: CAMPAIGN.toLowerCase(),
      mode,
    });
  });

  test.each([
    null,
    'x',
    {},
    { campaignId: 'nope', mode: 'count' },
    { campaignId: CAMPAIGN },
    { campaignId: CAMPAIGN, mode: 'on' },
    { campaignId: CAMPAIGN, mode: true },
  ])('refuses %j', (body) => {
    expect(parseNeedsBody(body)).toBeNull();
  });
});

describe('the body of a request to ask a save for the nights without sleep', () => {
  test.each([true, false])('is the campaign, in lower case, and %s', (on) => {
    expect(parseSleepBody({ campaignId: CAMPAIGN, on })).toStrictEqual({
      campaignId: CAMPAIGN.toLowerCase(),
      on,
    });
  });

  test.each([
    null,
    'x',
    {},
    { campaignId: 'nope', on: true },
    { campaignId: CAMPAIGN },
    { campaignId: CAMPAIGN, on: 'true' },
    { campaignId: CAMPAIGN, on: 1 },
  ])('refuses %j', (body) => {
    expect(parseSleepBody(body)).toBeNull();
  });
});

test('a request that names as many characters as a table may fits in what is read', () => {
  const body = {
    campaignId: CAMPAIGN,
    requestKey: KEY,
    day: 100000,
    kind: 'short',
    interrupted: false,
    characterIds: Array.from({ length: MAX_RESTERS }, (_, n) => id(n)),
  };
  expect(parseApplyBody(body)).not.toBeNull();
  expect(JSON.stringify(body).length).toBeLessThan(MAX_BODY_BYTES);
});

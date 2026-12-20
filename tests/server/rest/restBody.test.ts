import { describe, expect, test } from 'vitest';
import {
  MAX_RESTERS,
  parseApplyBody,
  parsePreviewBody,
  parseViewBody,
} from '../../../src/server/rest/restBody';

const CAMPAIGN = 'C0000000-0000-4000-8000-000000000001';
const KEY = 'E0000000-0000-4000-8000-000000000001';
const id = (n: number) => `a0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

describe('the body of a view request', () => {
  test('is the campaign, in lower case', () => {
    expect(parseViewBody({ campaignId: CAMPAIGN })).toStrictEqual({
      campaignId: CAMPAIGN.toLowerCase(),
    });
  });

  test.each([null, 'x', [], {}, { campaignId: 'nope' }, { campaignId: 7 }])(
    'refuses %j',
    (body) => {
      expect(parseViewBody(body)).toBeNull();
    },
  );
});

describe('the body of a preview request', () => {
  test('leaves who rests to the server when it names nobody', () => {
    expect(parsePreviewBody({ campaignId: CAMPAIGN })).toStrictEqual({
      campaignId: CAMPAIGN.toLowerCase(),
      characterIds: null,
    });
  });

  test('names who rests, each once, in lower case', () => {
    expect(
      parsePreviewBody({ campaignId: CAMPAIGN, characterIds: [id(1).toUpperCase(), id(2)] }),
    ).toStrictEqual({ campaignId: CAMPAIGN.toLowerCase(), characterIds: [id(1), id(2)] });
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
    });
    expect(parseApplyBody(body)?.characterIds).toBeNull();
  });

  test('reads nothing else', () => {
    expect(
      Object.keys(parseApplyBody({ ...body, hitPoints: 99, dice: '9d9' }) ?? {}).sort(),
    ).toStrictEqual(['campaignId', 'characterIds', 'day', 'requestKey']);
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
  ])('refuses %j', (bad) => {
    expect(parseApplyBody(bad)).toBeNull();
  });
});

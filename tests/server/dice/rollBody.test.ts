import { describe, expect, test } from 'vitest';
import { MAX_PURPOSE_LENGTH, parseRollBody } from '../../../src/server/dice/rollBody';

const CAMPAIGN = 'a0000000-0000-4000-8000-000000000001';
const KEY = 'b0000000-0000-4000-8000-000000000002';
const TOKEN = 'c0000000-0000-4000-8000-000000000003';

const valid = { campaignId: CAMPAIGN, spec: '1d20', purpose: 'Ataque', requestKey: KEY };

describe('a valid body', () => {
  test('is read field by field', () => {
    expect(parseRollBody(valid)).toStrictEqual({
      campaignId: CAMPAIGN,
      spec: '1d20',
      purpose: 'Ataque',
      requestKey: KEY,
      visibility: 'public',
    });
  });

  test('may be public, for the gm or for the person, and public when it says nothing', () => {
    for (const visibility of ['public', 'gm', 'self'] as const) {
      expect(parseRollBody({ ...valid, visibility })?.visibility).toBe(visibility);
    }
    expect(parseRollBody(valid)?.visibility).toBe('public');
  });

  test('may leave the token out or null, and the purpose empty', () => {
    expect(parseRollBody({ ...valid, purpose: '' })).not.toBeNull();
    expect(parseRollBody({ ...valid, actorTokenId: null })).toStrictEqual(parseRollBody(valid));
  });

  test('lowercases the ids so the same key is always the same key', () => {
    const upper = parseRollBody({
      ...valid,
      campaignId: CAMPAIGN.toUpperCase(),
      requestKey: KEY.toUpperCase(),
    });
    expect(upper).toMatchObject({ campaignId: CAMPAIGN, requestKey: KEY });
  });

  test('keeps the notation as it came, for the domain to judge', () => {
    expect(parseRollBody({ ...valid, spec: '' })?.spec).toBe('');
    expect(parseRollBody({ ...valid, spec: 'x'.repeat(5000) })?.spec).toHaveLength(5000);
  });

  test('ignores everything it does not know, a seed or a result included', () => {
    const body = parseRollBody({
      ...valid,
      seed: 7,
      total: 20,
      outcome: { total: 20 },
      animSeed: 1,
    });
    expect(body).toStrictEqual(parseRollBody(valid));
    expect(Object.keys(body ?? {}).sort()).toStrictEqual([
      'campaignId',
      'purpose',
      'requestKey',
      'spec',
      'visibility',
    ]);
  });
});

describe('purpose', () => {
  test('is at most 80 characters, counted as people count them', () => {
    expect(MAX_PURPOSE_LENGTH).toBe(80);
    expect(parseRollBody({ ...valid, purpose: 'ñ'.repeat(80) })).not.toBeNull();
    expect(parseRollBody({ ...valid, purpose: '😀'.repeat(80) })).not.toBeNull();
    expect(parseRollBody({ ...valid, purpose: 'ñ'.repeat(81) })).toBeNull();
  });

  test('has no control or invisible formatting characters', () => {
    for (const purpose of ['a\nb', 'a\tb', 'a\u0000b', 'a‮b', 'a​b', 'a\u0085b']) {
      expect(parseRollBody({ ...valid, purpose })).toBeNull();
    }
  });
});

describe('a body that is refused', () => {
  const bad: [string, unknown][] = [
    ['null', null],
    ['a string', 'x'],
    ['an array', [valid]],
    ['a number', 3],
    ['no campaign', { ...valid, campaignId: undefined }],
    ['a campaign that is not a uuid', { ...valid, campaignId: 'nope' }],
    ['a campaign with an extra character', { ...valid, campaignId: `${CAMPAIGN}0` }],
    ['a campaign with a prefix', { ...valid, campaignId: `x${CAMPAIGN}` }],
    ['a campaign with a trailing newline', { ...valid, campaignId: `${CAMPAIGN}\n` }],
    ['a campaign that is a number', { ...valid, campaignId: 5 }],
    ['a campaign that is a list with a uuid', { ...valid, campaignId: [CAMPAIGN] }],
    ['a key that is a list with a uuid', { ...valid, requestKey: [KEY] }],
    ['no key', { ...valid, requestKey: undefined }],
    ['a key that is not a uuid', { ...valid, requestKey: 'abc' }],
    ['a key with a trailing newline', { ...valid, requestKey: `${KEY}\n` }],
    ['a token, which is not accepted yet', { ...valid, actorTokenId: TOKEN }],
    ['a token that is not a uuid', { ...valid, actorTokenId: 'tok' }],
    ['an array with the fields', Object.assign([], valid)],
    ['nothing', undefined],
    ['no spec', { ...valid, spec: undefined }],
    ['a spec that is a number', { ...valid, spec: 20 }],
    ['no purpose', { ...valid, purpose: undefined }],
    ['a purpose that is a number', { ...valid, purpose: 1 }],
    ['a visibility that is unknown', { ...valid, visibility: 'everyone' }],
    ['a visibility in capitals', { ...valid, visibility: 'GM' }],
    ['a visibility that is null', { ...valid, visibility: null }],
    ['a visibility that is a number', { ...valid, visibility: 1 }],
  ];
  test.each(bad)('%s', (_name, body) => {
    expect(parseRollBody(body)).toBeNull();
  });
});

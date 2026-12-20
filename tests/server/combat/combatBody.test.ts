import { describe, expect, test } from 'vitest';
import {
  MAX_COMBATANTS,
  parseEndBody,
  parseEndTurnBody,
  parseHoldBody,
  parseStartBody,
  parseViewBody,
} from '../../../src/server/combat/combatBody';

const C = 'C0000000-0000-4000-8000-000000000001';
const K = 'E0000000-0000-4000-8000-000000000001';
const A = 'A0000000-0000-4000-8000-000000000001';
const B = 'a0000000-0000-4000-8000-000000000002';

describe('the body of a start', () => {
  test('is the campaign, the key, the tokens that fight and which are surprised, in lower case', () => {
    expect(
      parseStartBody({ campaignId: C, requestKey: K, tokenIds: [A, B], surprised: [B] }),
    ).toStrictEqual({
      campaignId: C.toLowerCase(),
      requestKey: K.toLowerCase(),
      tokenIds: [A.toLowerCase(), B],
      surprised: [B],
    });
    expect(
      parseStartBody({ campaignId: C, requestKey: K, tokenIds: [A] })?.surprised,
    ).toStrictEqual([]);
  });

  test('reads nothing else', () => {
    expect(
      parseStartBody({
        campaignId: C,
        requestKey: K,
        tokenIds: [A],
        initiative: 30,
        controller: 'gm',
      }),
    ).toStrictEqual({
      campaignId: C.toLowerCase(),
      requestKey: K.toLowerCase(),
      tokenIds: [A.toLowerCase()],
      surprised: [],
    });
  });

  test.each([
    ['not an object', 'x'],
    ['an array', []],
    ['null', null],
    ['no campaign', { requestKey: K, tokenIds: [A] }],
    ['a campaign that is no id', { campaignId: 'x', requestKey: K, tokenIds: [A] }],
    ['no key', { campaignId: C, tokenIds: [A] }],
    ['a key that is no id', { campaignId: C, requestKey: 'x', tokenIds: [A] }],
    ['no tokens', { campaignId: C, requestKey: K }],
    ['an empty list of tokens', { campaignId: C, requestKey: K, tokenIds: [] }],
    ['tokens that are no list', { campaignId: C, requestKey: K, tokenIds: A }],
    ['a token that is no id', { campaignId: C, requestKey: K, tokenIds: [A, 'x'] }],
    ['a token twice', { campaignId: C, requestKey: K, tokenIds: [A, A.toLowerCase()] }],
    ['a surprised that is no list', { campaignId: C, requestKey: K, tokenIds: [A], surprised: A }],
    [
      'a surprised that does not fight',
      { campaignId: C, requestKey: K, tokenIds: [A], surprised: [B] },
    ],
    ['a surprised twice', { campaignId: C, requestKey: K, tokenIds: [A], surprised: [A, A] }],
  ])('refuses %s', (_name, body) => {
    expect(parseStartBody(body)).toBeNull();
  });

  test('takes as many tokens as a combat holds and no more', () => {
    const ids = (count: number) =>
      Array.from(
        { length: count },
        (_, n) => `a0000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
      );
    expect(
      parseStartBody({ campaignId: C, requestKey: K, tokenIds: ids(MAX_COMBATANTS) }),
    ).not.toBeNull();
    expect(
      parseStartBody({ campaignId: C, requestKey: K, tokenIds: ids(MAX_COMBATANTS + 1) }),
    ).toBeNull();
  });
});

describe('the body of an end of turn', () => {
  test('refuses null', () => {
    expect(parseEndTurnBody(null)).toBeNull();
  });

  test('is the campaign, the key and the turn the caller saw', () => {
    expect(parseEndTurnBody({ campaignId: C, requestKey: K, round: 2, position: 3 })).toStrictEqual(
      {
        campaignId: C.toLowerCase(),
        requestKey: K.toLowerCase(),
        round: 2,
        position: 3,
      },
    );
  });

  test.each([
    ['not an object', 3],
    ['no campaign', { requestKey: K, round: 1, position: 1 }],
    ['no key', { campaignId: C, round: 1, position: 1 }],
    ['no round', { campaignId: C, requestKey: K, position: 1 }],
    ['a round of 0', { campaignId: C, requestKey: K, round: 0, position: 1 }],
    ['a round that is no whole number', { campaignId: C, requestKey: K, round: 1.5, position: 1 }],
    ['a round that is a text', { campaignId: C, requestKey: K, round: '1', position: 1 }],
    ['a round beyond the limit', { campaignId: C, requestKey: K, round: 10001, position: 1 }],
    ['a position of 0', { campaignId: C, requestKey: K, round: 1, position: 0 }],
    ['no position', { campaignId: C, requestKey: K, round: 1 }],
  ])('refuses %s', (_name, body) => {
    expect(parseEndTurnBody(body)).toBeNull();
  });

  test('takes the last round and the first position', () => {
    expect(
      parseEndTurnBody({ campaignId: C, requestKey: K, round: 10000, position: 1 }),
    ).not.toBeNull();
    expect(
      parseEndTurnBody({ campaignId: C, requestKey: K, round: 1, position: 10000 }),
    ).not.toBeNull();
    expect(
      parseEndTurnBody({ campaignId: C, requestKey: K, round: 1, position: 10001 }),
    ).toBeNull();
  });
});

describe('the body of an end', () => {
  test('is the campaign', () => {
    expect(parseEndBody({ campaignId: C })).toStrictEqual({ campaignId: C.toLowerCase() });
    expect(parseEndBody({ campaignId: 'x' })).toBeNull();
    expect(parseEndBody(null)).toBeNull();
  });
});

describe('the body of a view', () => {
  test('is the campaign and who looks, the group if nobody is said', () => {
    expect(parseViewBody({ campaignId: C })).toStrictEqual({
      campaignId: C.toLowerCase(),
      viewer: 'party',
    });
    expect(parseViewBody({ campaignId: C, viewer: 'party' })?.viewer).toBe('party');
    expect(parseViewBody({ campaignId: C, viewer: 'gm' })?.viewer).toBe('gm');
    expect(parseViewBody({ campaignId: C, viewer: A })?.viewer).toBe(A.toLowerCase());
  });

  test('refuses anyone who is no id and a body that is none', () => {
    expect(parseViewBody({ campaignId: C, viewer: 'everyone' })).toBeNull();
    expect(parseViewBody({ campaignId: C, viewer: 3 })).toBeNull();
    expect(parseViewBody({ campaignId: 'x' })).toBeNull();
    expect(parseViewBody([])).toBeNull();
  });
});

describe('the body of a hold', () => {
  test('is the campaign, the creature and whether it keeps its reaction, in lower case', () => {
    expect(parseHoldBody({ campaignId: C, tokenId: A, hold: true })).toStrictEqual({
      campaignId: C.toLowerCase(),
      tokenId: A.toLowerCase(),
      hold: true,
    });
    expect(parseHoldBody({ campaignId: C, tokenId: A, hold: false })?.hold).toBe(false);
  });

  test('refuses a switch that is not a flag, ids that are none and a body that is none', () => {
    expect(parseHoldBody({ campaignId: C, tokenId: A, hold: 'yes' })).toBeNull();
    expect(parseHoldBody({ campaignId: C, tokenId: A })).toBeNull();
    expect(parseHoldBody({ campaignId: 'x', tokenId: A, hold: true })).toBeNull();
    expect(parseHoldBody({ campaignId: C, tokenId: 'x', hold: true })).toBeNull();
    expect(parseHoldBody([])).toBeNull();
    expect(parseHoldBody(null)).toBeNull();
  });
});

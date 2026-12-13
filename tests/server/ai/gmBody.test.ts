import { describe, expect, test } from 'vitest';
import { MAX_INPUT_LENGTH, parseGmBody } from '../../../src/server/ai/gmBody';

const CAMPAIGN = 'C0000000-0000-4000-8000-000000000001';
const BOARD = 'B0000000-0000-4000-8000-000000000001';
const ids = { campaignId: CAMPAIGN, boardId: BOARD };

describe('parseGmBody', () => {
  test('reads the two ids in lower case and no input as null', () => {
    expect(parseGmBody(ids)).toStrictEqual({
      campaignId: CAMPAIGN.toLowerCase(),
      boardId: BOARD.toLowerCase(),
      input: null,
    });
    expect(parseGmBody({ ...ids, input: null })?.input).toBeNull();
  });

  test('reads the input trimmed', () => {
    expect(parseGmBody({ ...ids, input: '  Abro la puerta.  ' })).toStrictEqual({
      campaignId: CAMPAIGN.toLowerCase(),
      boardId: BOARD.toLowerCase(),
      input: 'Abro la puerta.',
    });
  });

  test('takes an input of exactly 500 characters and refuses 501, counting characters', () => {
    expect(MAX_INPUT_LENGTH).toBe(500);
    expect(parseGmBody({ ...ids, input: 'ñ'.repeat(500) })?.input).toBe('ñ'.repeat(500));
    expect(parseGmBody({ ...ids, input: 'ñ'.repeat(501) })).toBeNull();
    expect(parseGmBody({ ...ids, input: '🎲'.repeat(500) })?.input).toBe('🎲'.repeat(500));
    expect(parseGmBody({ ...ids, input: '🎲'.repeat(501) })).toBeNull();
  });

  test('refuses an input that is empty, blank, not text or not clean', () => {
    for (const input of ['', '   ', 5, true, {}, ['a'], 'a\u0007b', 'a‮b', 'a\ud800']) {
      expect(parseGmBody({ ...ids, input })).toBeNull();
    }
  });

  test('refuses ids that are missing or not uuids, and a body that is not an object', () => {
    expect(parseGmBody({ boardId: BOARD })).toBeNull();
    expect(parseGmBody({ campaignId: CAMPAIGN })).toBeNull();
    expect(parseGmBody({ ...ids, campaignId: 'x' })).toBeNull();
    expect(parseGmBody({ ...ids, boardId: 7 })).toBeNull();
    for (const body of [null, undefined, 'x', 3, [ids]]) expect(parseGmBody(body)).toBeNull();
  });

  test('ignores every other field', () => {
    expect(parseGmBody({ ...ids, userId: 'x', actor: 'human', tools: [] })).toStrictEqual({
      campaignId: CAMPAIGN.toLowerCase(),
      boardId: BOARD.toLowerCase(),
      input: null,
    });
  });
});

import { describe, expect, test } from 'vitest';
import { parseCompanionBody } from '../../../src/server/ai/companionBody';

const CAMPAIGN = 'C0000000-0000-4000-8000-000000000001';
const BOARD = 'B0000000-0000-4000-8000-000000000001';
const COMPANION = 'D0000000-0000-4000-8000-000000000001';
const ids = { campaignId: CAMPAIGN, boardId: BOARD, companionId: COMPANION };

describe('parseCompanionBody', () => {
  test('reads the three ids in lower case and the input, and ignores every other field', () => {
    expect(parseCompanionBody({ ...ids, userId: 'x', input: ' hi ', extra: 1 })).toStrictEqual({
      campaignId: CAMPAIGN.toLowerCase(),
      boardId: BOARD.toLowerCase(),
      companionId: COMPANION.toLowerCase(),
      input: 'hi',
    });
  });

  test('has no input when the body has none', () => {
    expect(parseCompanionBody(ids)?.input).toBeNull();
  });

  test("refuses an input that is not one of the game master's", () => {
    expect(parseCompanionBody({ ...ids, input: 3 })).toBeNull();
    expect(parseCompanionBody({ ...ids, input: '  ' })).toBeNull();
    expect(parseCompanionBody({ ...ids, input: 'x'.repeat(501) })).toBeNull();
  });

  test.each(['campaignId', 'boardId', 'companionId'])('refuses a missing %s', (key) => {
    expect(parseCompanionBody({ ...ids, [key]: undefined })).toBeNull();
  });

  test.each(['campaignId', 'boardId', 'companionId'])('refuses a %s that is not a uuid', (key) => {
    expect(parseCompanionBody({ ...ids, [key]: 'x' })).toBeNull();
    expect(parseCompanionBody({ ...ids, [key]: 7 })).toBeNull();
  });

  test('refuses a body that is not an object', () => {
    for (const body of [null, undefined, 'x', 3, [ids]]) {
      expect(parseCompanionBody(body)).toBeNull();
    }
  });
});

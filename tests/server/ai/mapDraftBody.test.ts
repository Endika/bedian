import { describe, expect, test } from 'vitest';
import {
  DRAFT_MAP_ACTION,
  MAX_MAP_REQUEST_LENGTH,
} from '../../../src/domain/board/plan/mapRequest';
import { MAX_BODY_BYTES } from '../../../src/server/ai/gmHttp';
import { parseMapDraftBody } from '../../../src/server/ai/mapDraftBody';

const CAMPAIGN = 'abcdefab-1111-4111-8111-111111111111';
const body = (over: Record<string, unknown> = {}) => ({
  campaignId: CAMPAIGN,
  request: 'Una cripta húmeda.',
  ...over,
});

test('the action and the longest request are these', () => {
  expect(DRAFT_MAP_ACTION).toBe('draft-map');
  expect(MAX_MAP_REQUEST_LENGTH).toBe(400);
});

describe('a body that is valid', () => {
  test('is read with only the fields it knows, and the campaign in lower case', () => {
    expect(
      parseMapDraftBody({
        ...body({ campaignId: CAMPAIGN.toUpperCase() }),
        action: DRAFT_MAP_ACTION,
        tableSettings: { lines: [] },
      }),
    ).toStrictEqual({ campaignId: CAMPAIGN, request: 'Una cripta húmeda.', secrets: false });
  });

  test('asks for traps and secrets only when it says true, and anything else is no', () => {
    expect(parseMapDraftBody(body({ secrets: true }))?.secrets).toBe(true);
    expect(parseMapDraftBody(body({ secrets: false }))?.secrets).toBe(false);
    for (const secrets of ['true', 1, null, {}, [true], undefined]) {
      expect(parseMapDraftBody(body({ secrets }))?.secrets).toBe(false);
    }
  });

  test('has the request without the spaces around it', () => {
    expect(parseMapDraftBody(body({ request: '  Una cripta.  ' }))?.request).toBe('Una cripta.');
  });

  test('may hold a request of the longest length, counted in characters', () => {
    expect(
      parseMapDraftBody(body({ request: '🐉'.repeat(MAX_MAP_REQUEST_LENGTH) })),
    ).not.toBeNull();
  });

  test('fits the body a request may have, even with a request of the longest length in characters of 4 bytes', () => {
    const json = JSON.stringify(
      body({ action: DRAFT_MAP_ACTION, request: '🐉'.repeat(MAX_MAP_REQUEST_LENGTH) }),
    );
    expect(new TextEncoder().encode(json).length).toBeLessThan(MAX_BODY_BYTES);
  });
});

describe('a body that is not valid', () => {
  test.each([
    ['null', null],
    ['a list', []],
    ['a text', 'x'],
    ['a campaign that is not a UUID', body({ campaignId: 'c' })],
    ['no campaign', body({ campaignId: undefined })],
    ['a request that is not text', body({ request: 3 })],
    ['a blank request', body({ request: '  ' })],
    ['a request that is too long', body({ request: 'a'.repeat(MAX_MAP_REQUEST_LENGTH + 1) })],
    ['a request with a control character', body({ request: 'a\u0000b' })],
  ])('is refused for %s', (_name, value) => {
    expect(parseMapDraftBody(value)).toBeNull();
  });
});

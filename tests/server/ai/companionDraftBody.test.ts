import { describe, expect, test } from 'vitest';
import {
  COMPANION_ACTION,
  MAX_AI_COMPANIONS,
  MAX_CONCEPT_LENGTH,
} from '../../../src/domain/campaign/companion/companionRequest';
import { parseCompanionDraftBody } from '../../../src/server/ai/companionDraftBody';
import { MAX_BODY_BYTES } from '../../../src/server/ai/gmHttp';

const CAMPAIGN = 'abcdefab-1111-4111-8111-111111111111';
const body = (over: Record<string, unknown> = {}) => ({
  campaignId: CAMPAIGN,
  concept: 'Una clériga gruñona.',
  level: 3,
  ...over,
});

test('the action, the limits of a concept and of a table are these', () => {
  expect(COMPANION_ACTION).toBe('draft-companion');
  expect(MAX_CONCEPT_LENGTH).toBe(300);
  expect(MAX_AI_COMPANIONS).toBe(3);
});

describe('a body that is valid', () => {
  test('is read with only the fields it knows, and the campaign in lower case', () => {
    expect(
      parseCompanionDraftBody({
        ...body({ campaignId: CAMPAIGN.toUpperCase() }),
        profileId: 'otro',
        tableSettings: { lines: [] },
      }),
    ).toStrictEqual({ campaignId: CAMPAIGN, concept: 'Una clériga gruñona.', level: 3 });
  });

  test('has the concept without the spaces around it', () => {
    expect(parseCompanionDraftBody(body({ concept: '  Una clériga.  ' }))?.concept).toBe(
      'Una clériga.',
    );
  });

  test.each([1, 20])('may be of level %i', (level) => {
    expect(parseCompanionDraftBody(body({ level }))?.level).toBe(level);
  });

  test('may hold a concept of the longest length, counted in characters', () => {
    expect(
      parseCompanionDraftBody(body({ concept: '🐉'.repeat(MAX_CONCEPT_LENGTH) })),
    ).not.toBeNull();
  });

  test('fits the body a request may have, even with a concept of 300 characters of 4 bytes', () => {
    const json = JSON.stringify(
      body({ action: COMPANION_ACTION, concept: '🐉'.repeat(MAX_CONCEPT_LENGTH) }),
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
    ['a concept that is not text', body({ concept: 3 })],
    ['a blank concept', body({ concept: '  ' })],
    ['a concept that is too long', body({ concept: 'a'.repeat(MAX_CONCEPT_LENGTH + 1) })],
    ['a concept with a control character', body({ concept: 'a\u0000b' })],
    ['a level of 0', body({ level: 0 })],
    ['a level of 21', body({ level: 21 })],
    ['a level with decimals', body({ level: 2.5 })],
    ['a level that is text', body({ level: '3' })],
    ['no level', body({ level: undefined })],
  ])('is refused for %s', (_name, value) => {
    expect(parseCompanionDraftBody(value)).toBeNull();
  });
});

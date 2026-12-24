import { expect, test } from 'vitest';
import { MAX_MAP_REQUEST_LENGTH } from '../../../src/domain/board/plan/mapRequest';
import { parseMapDraftBody } from '../../../src/server/ai/mapDraftBody';
import { slipsThrough } from '../slipsThrough';

const ID = 'A0000000-0000-4000-8000-000000000001';
const draft = { campaignId: ID, request: ' Una cripta. ' };
const read = {
  campaignId: ID.toLowerCase(),
  request: 'Una cripta.',
  secrets: false,
  arriving: false,
};

test('a map is asked for with an idea, and has secrets only when that is said as true', () => {
  expect(parseMapDraftBody({ ...draft, extra: 1 })).toStrictEqual(read);
  expect(parseMapDraftBody({ ...draft, secrets: true })).toStrictEqual({ ...read, secrets: true });
  expect(parseMapDraftBody({ ...draft, secrets: 'true' })).toStrictEqual(read);
  expect(parseMapDraftBody({ ...draft, arriving: true })).toStrictEqual({
    ...read,
    arriving: true,
  });
  expect(parseMapDraftBody({ ...draft, arriving: 'true' })).toStrictEqual(read);
  const longest = '🐸'.repeat(MAX_MAP_REQUEST_LENGTH);
  expect(parseMapDraftBody({ ...draft, request: longest })?.request).toBe(longest);
  expect(
    slipsThrough(parseMapDraftBody, draft, {
      campaignId: ['x'],
      request: [' ', undefined, 'a'.repeat(MAX_MAP_REQUEST_LENGTH + 1)],
    }),
  ).toStrictEqual([]);
});

import { expect, test } from 'vitest';
import { MAX_MAP_REQUEST_LENGTH } from '../../../src/domain/board/plan/mapRequest';
import { parseMapDraftBody } from '../../../src/server/ai/mapDraftBody';
import { slipsThrough } from '../slipsThrough';

const ID = 'A0000000-0000-4000-8000-000000000001';
const draft = { campaignId: ID, request: ' Una cripta. ', secrets: true, arriving: false };

test('a map is asked for with an idea, whether it may have secrets and whether the party is on its way', () => {
  expect(parseMapDraftBody({ ...draft, extra: 1 })).toStrictEqual({
    campaignId: ID.toLowerCase(),
    request: 'Una cripta.',
    secrets: true,
    arriving: false,
  });
  const longest = '🐸'.repeat(MAX_MAP_REQUEST_LENGTH);
  expect(parseMapDraftBody({ ...draft, request: longest })?.request).toBe(longest);
  expect(
    slipsThrough(parseMapDraftBody, draft, {
      campaignId: ['x'],
      secrets: ['true', undefined],
      arriving: ['true', undefined],
      request: [' ', undefined, 'a'.repeat(MAX_MAP_REQUEST_LENGTH + 1)],
    }),
  ).toStrictEqual([]);
});

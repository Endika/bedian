import { expect, test } from 'vitest';
import { parseOpenStoryBody } from '../../../src/server/turn/openStoryBody';

const ID = 'C0000000-0000-4000-8000-000000000001';

test('reads the campaign, lowercased, and nothing else', () => {
  expect(parseOpenStoryBody({ action: 'open', campaignId: ID, boardId: 'x' })).toStrictEqual({
    campaignId: ID.toLowerCase(),
  });
});

test.each([null, 'x', [], {}, { campaignId: 'nope' }, { campaignId: 7 }])('refuses %j', (body) => {
  expect(parseOpenStoryBody(body)).toBeNull();
});

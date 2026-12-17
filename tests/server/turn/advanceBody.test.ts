import { describe, expect, test } from 'vitest';
import { parseAdvanceBody } from '../../../src/server/turn/advanceBody';

const CAMPAIGN = 'C0000000-0000-4000-8000-000000000001';

describe('parseAdvanceBody', () => {
  test('reads the campaign in lower case and ignores every other field', () => {
    expect(
      parseAdvanceBody({ action: 'advance', campaignId: CAMPAIGN, boardId: 'x' }),
    ).toStrictEqual({ campaignId: CAMPAIGN.toLowerCase() });
  });

  test.each([
    ['a missing campaign', { action: 'advance' }],
    ['a campaign that is no id', { campaignId: 'nope' }],
    ['a campaign that is not text', { campaignId: 7 }],
    ['a list', [CAMPAIGN]],
    ['null', null],
    ['text', CAMPAIGN],
  ])('refuses %s', (_name, body) => {
    expect(parseAdvanceBody(body)).toBeNull();
  });
});

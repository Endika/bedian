import { describe, expect, test } from 'vitest';
import { MAX_SESSION_NUMBER } from '../../../src/domain/campaign/sessionRequest';
import { parseSummaryBody } from '../../../src/server/session/summaryBody';

const CAMPAIGN = '11111111-1111-4111-8111-111111111111';

describe('parseSummaryBody', () => {
  test('reads the campaign, the number and that it is not a retry', () => {
    expect(parseSummaryBody({ campaignId: CAMPAIGN, number: 3 })).toStrictEqual({
      campaignId: CAMPAIGN,
      number: 3,
      retry: false,
    });
  });

  test('reads a retry only when it is true', () => {
    expect(parseSummaryBody({ campaignId: CAMPAIGN, number: 3, retry: true })?.retry).toBe(true);
    expect(parseSummaryBody({ campaignId: CAMPAIGN, number: 3, retry: false })?.retry).toBe(false);
  });

  test('reads only the known fields, and the campaign in lower case', () => {
    expect(
      parseSummaryBody({
        campaignId: CAMPAIGN.toUpperCase(),
        number: 1,
        summary: 'x',
        action: 'a',
      }),
    ).toStrictEqual({ campaignId: CAMPAIGN, number: 1, retry: false });
  });

  test.each([
    ['not an object', 'x'],
    ['null', null],
    ['no campaign', { number: 1 }],
    ['a campaign that is not an id', { campaignId: 'nope', number: 1 }],
    ['no number', { campaignId: CAMPAIGN }],
    ['a number below 1', { campaignId: CAMPAIGN, number: 0 }],
    ['a number that is not whole', { campaignId: CAMPAIGN, number: 1.5 }],
    ['a number as text', { campaignId: CAMPAIGN, number: '1' }],
    ['a number past the most', { campaignId: CAMPAIGN, number: MAX_SESSION_NUMBER + 1 }],
    ['a retry that is not a boolean', { campaignId: CAMPAIGN, number: 1, retry: 'yes' }],
    ['a retry that is null', { campaignId: CAMPAIGN, number: 1, retry: null }],
  ])('refuses %s', (_, body) => {
    expect(parseSummaryBody(body)).toBeNull();
  });

  test('accepts the first and the last number', () => {
    expect(parseSummaryBody({ campaignId: CAMPAIGN, number: 1 })?.number).toBe(1);
    expect(parseSummaryBody({ campaignId: CAMPAIGN, number: MAX_SESSION_NUMBER })?.number).toBe(
      MAX_SESSION_NUMBER,
    );
  });
});

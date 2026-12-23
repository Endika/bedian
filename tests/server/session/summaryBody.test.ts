import { expect, test } from 'vitest';
import { MAX_SESSION_NUMBER } from '../../../src/domain/campaign/sessionRequest';
import { parseSummaryBody } from '../../../src/server/session/summaryBody';
import { slipsThrough } from '../slipsThrough';

const ID = 'A0000000-0000-4000-8000-000000000001';

test('a summary is asked for by the number of its session, and tried again only when it is said', () => {
  const summary = { campaignId: ID, number: 1 };
  const read = { campaignId: ID.toLowerCase(), number: 1, retry: false };
  expect(parseSummaryBody({ ...summary, extra: 1 })).toStrictEqual(read);
  expect(parseSummaryBody({ ...summary, retry: true })).toStrictEqual({ ...read, retry: true });
  expect(parseSummaryBody({ ...summary, number: MAX_SESSION_NUMBER })).not.toBeNull();
  expect(
    slipsThrough(parseSummaryBody, summary, {
      campaignId: ['x'],
      number: [0, MAX_SESSION_NUMBER + 1, undefined],
      retry: ['yes', null],
    }),
  ).toStrictEqual([]);
});

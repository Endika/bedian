import { expect, test } from 'vitest';
import { parseApproveBody } from '../../../src/server/ai/proposalBody';
import { slipsThrough } from '../slipsThrough';

const ID = 'A0000000-0000-4000-8000-000000000001';
const approve = { action: 'approve_proposal', campaignId: ID, proposalId: ID };
const read = { campaignId: ID.toLowerCase(), proposalId: ID.toLowerCase() };

test('an approval may bring the text of each block, or null for one that was removed', () => {
  expect(parseApproveBody({ ...approve, userId: 'y' })).toStrictEqual({ ...read, texts: null });
  for (const texts of [null, [], ['Hola', '', null], Array(40).fill('a')]) {
    expect(parseApproveBody({ ...approve, texts })).toStrictEqual({ ...read, texts });
  }
  expect(
    slipsThrough(parseApproveBody, approve, {
      action: ['other', undefined],
      campaignId: ['x'],
      proposalId: ['x'],
      texts: ['a', [5], [undefined], Array(41).fill('a')],
    }),
  ).toStrictEqual([]);
});

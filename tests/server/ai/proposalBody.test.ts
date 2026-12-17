import { describe, expect, test } from 'vitest';
import { parseApproveBody } from '../../../src/server/ai/proposalBody';

const CAMPAIGN = 'C0000000-0000-4000-8000-000000000001';
const PROPOSAL = 'D0000000-0000-4000-8000-000000000001';
const base = { action: 'approve_proposal', campaignId: CAMPAIGN, proposalId: PROPOSAL };

describe('parseApproveBody', () => {
  test('reads the two ids in lower case and no texts as null', () => {
    const expected = {
      campaignId: CAMPAIGN.toLowerCase(),
      proposalId: PROPOSAL.toLowerCase(),
      texts: null,
    };
    expect(parseApproveBody(base)).toStrictEqual(expected);
    expect(parseApproveBody({ ...base, texts: null })).toStrictEqual(expected);
  });

  test('reads the texts as they are, and an empty list', () => {
    expect(parseApproveBody({ ...base, texts: ['Hola', ''] })?.texts).toStrictEqual(['Hola', '']);
    expect(parseApproveBody({ ...base, texts: [] })?.texts).toStrictEqual([]);
  });

  test('reads a null as a block that was removed', () => {
    expect(parseApproveBody({ ...base, texts: ['Hola', null] })?.texts).toStrictEqual([
      'Hola',
      null,
    ]);
    expect(parseApproveBody({ ...base, texts: [null] })?.texts).toStrictEqual([null]);
    expect(parseApproveBody({ ...base, texts: [undefined] })).toBeNull();
    expect(parseApproveBody({ ...base, texts: [null, 5] })).toBeNull();
  });

  test('takes 40 texts and refuses 41, or any that is not text, or a list that is not one', () => {
    expect(parseApproveBody({ ...base, texts: Array(40).fill('a') })?.texts).toHaveLength(40);
    expect(parseApproveBody({ ...base, texts: Array(41).fill('a') })).toBeNull();
    expect(parseApproveBody({ ...base, texts: ['a', 5] })).toBeNull();
    expect(parseApproveBody({ ...base, texts: 'a' })).toBeNull();
    expect(parseApproveBody({ ...base, texts: { 0: 'a' } })).toBeNull();
  });

  test('refuses another action, ids that are not uuids and a body that is not an object', () => {
    expect(parseApproveBody({ ...base, action: 'other' })).toBeNull();
    expect(parseApproveBody({ campaignId: CAMPAIGN, proposalId: PROPOSAL })).toBeNull();
    expect(parseApproveBody({ ...base, campaignId: 'x' })).toBeNull();
    expect(parseApproveBody({ ...base, proposalId: 5 })).toBeNull();
    for (const body of [null, undefined, 'x', 5, [base]]) {
      expect(parseApproveBody(body)).toBeNull();
    }
  });

  test('ignores every other field', () => {
    expect(Object.keys(parseApproveBody({ ...base, input: 'x', userId: 'y' }) ?? {})).toStrictEqual(
      ['campaignId', 'proposalId', 'texts'],
    );
  });
});

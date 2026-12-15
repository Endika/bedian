import { describe, expect, test } from 'vitest';
import { narrationFromRow, proposalFromRow } from '../../../src/application/ai/proposals';

const proposalRow = {
  id: 'p1',
  campaign_id: 'c1',
  board_id: 'b1',
  requested_by: 'u1',
  input: null,
  blocks: [
    { kind: 'narration', text: 'La puerta cruje.' },
    { kind: 'speech', speakerId: 't1', text: 'Alto.' },
  ],
  calls: [
    { id: 'c1', name: 'move_token', args: { tokenId: 't1', x: 1, y: 2 } },
    { id: 'c2', name: 'start_combat', args: { tokenIds: ['t1', 't2'], loud: true } },
  ],
  names: { t1: 'Mara' },
  status: 'pending',
  created_at: '2027-04-10T10:00:00+00:00',
  decided_at: null,
};

const narrationRow = {
  id: 'n1',
  campaign_id: 'c1',
  proposal_id: null,
  blocks: [{ kind: 'narration', text: 'Hola' }],
  names: {},
  edited: true,
  created_at: '2027-04-10T10:00:00+00:00',
};

describe('proposalFromRow', () => {
  test('reads a row of the table into what the panel shows', () => {
    expect(proposalFromRow(proposalRow)).toStrictEqual({
      id: 'p1',
      campaignId: 'c1',
      boardId: 'b1',
      input: null,
      blocks: proposalRow.blocks,
      calls: proposalRow.calls,
      names: { t1: 'Mara' },
      createdAt: '2027-04-10T10:00:00+00:00',
    });
  });

  test('refuses what is not exactly a row: extra or missing columns, odd blocks, calls or status', () => {
    const bad = [
      { ...proposalRow, extra: 1 },
      { ...proposalRow, status: 'maybe' },
      { ...proposalRow, blocks: [{ kind: 'shout', text: 'x' }] },
      { ...proposalRow, blocks: [{ kind: 'speech', text: 'x' }] },
      { ...proposalRow, calls: [{ id: 'c', name: 'n', args: { a: { b: 1 } } }] },
      { ...proposalRow, calls: [{ id: 'c', name: 'n', args: { a: Number.NaN } }] },
      { ...proposalRow, calls: [{ id: 'c', name: 'n', args: { a: [1] } }] },
      { ...proposalRow, names: { t1: 5 } },
      null,
      'row',
    ];
    for (const value of bad) expect(proposalFromRow(value)).toBeNull();
    const { names: _names, ...missing } = proposalRow;
    expect(proposalFromRow(missing)).toBeNull();
  });
});

describe('narrationFromRow', () => {
  test('reads a row of the table', () => {
    expect(narrationFromRow(narrationRow)).toStrictEqual({
      id: 'n1',
      blocks: narrationRow.blocks,
      names: {},
      edited: true,
      createdAt: '2027-04-10T10:00:00+00:00',
    });
  });

  test('refuses what is not exactly a row', () => {
    for (const value of [
      { ...narrationRow, edited: 'yes' },
      { ...narrationRow, extra: 1 },
      { ...narrationRow, blocks: 'x' },
      null,
    ]) {
      expect(narrationFromRow(value)).toBeNull();
    }
  });
});

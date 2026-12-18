import { describe, expect, test } from 'vitest';
import type { ChatLine } from '../../../src/application/gamelog/chatLines';
import { toTimeline } from '../../../src/application/gamelog/timeline';

const line = (seq: number): ChatLine => ({
  seq,
  who: 'Ana',
  createdAt: '2027-01-01T10:00:00Z',
  by: { actor: { kind: 'person', userId: 'ana' } },
  kind: 'action',
  text: `línea ${seq}`,
});

describe('the timeline of the chat', () => {
  test('is the lines of the record, each under its sequence number', () => {
    const lines = [line(1), line(2)];
    expect(toTimeline(lines)).toStrictEqual([
      { key: 'event:1', line: lines[0] },
      { key: 'event:2', line: lines[1] },
    ]);
  });

  test('is empty when the record is', () => {
    expect(toTimeline([])).toStrictEqual([]);
  });
});

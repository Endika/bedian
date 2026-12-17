import { describe, expect, test } from 'vitest';
import type { PublishedNarration } from '../../../src/application/ai/proposals';
import type { ChatLine } from '../../../src/application/gamelog/chatLines';
import { toTimeline } from '../../../src/application/gamelog/timeline';

const line = (seq: number, createdAt: string): ChatLine => ({
  seq,
  who: 'Ana',
  createdAt,
  by: { actor: { kind: 'person', userId: 'ana' } },
  kind: 'action',
  text: `línea ${seq}`,
});

const narration = (
  id: string,
  createdAt: string,
  texts: readonly string[],
): PublishedNarration => ({
  id,
  blocks: texts.map((text) => ({ kind: 'narration' as const, text })),
  names: {},
  edited: false,
  createdAt,
});

const keys = (entries: ReturnType<typeof toTimeline>) => entries.map((entry) => entry.key);

describe('the timeline of the chat', () => {
  test('is the lines of the record when no narration is waiting', () => {
    const lines = [line(1, '2027-01-01T10:00:00Z'), line(2, '2027-01-01T10:01:00Z')];
    expect(toTimeline(lines, [])).toStrictEqual([
      { key: 'event:1', line: lines[0] },
      { key: 'event:2', line: lines[1] },
    ]);
  });

  test('puts a narration between the lines it came between', () => {
    const lines = [line(1, '2027-01-01T10:00:00Z'), line(2, '2027-01-01T10:05:00Z')];
    const entries = toTimeline(lines, [narration('n1', '2027-01-01T10:02:00Z', ['Truena.'])]);
    expect(keys(entries)).toStrictEqual(['event:1', 'narration:n1:0', 'event:2']);
    expect(entries[1]?.line).toStrictEqual({
      seq: 0,
      who: 'Narración',
      createdAt: '2027-01-01T10:02:00Z',
      by: { actor: { kind: 'ai_gm' } },
      kind: 'narration',
      text: 'Truena.',
    });
  });

  test('puts what was written at the same instant before the narration', () => {
    const lines = [line(1, '2027-01-01T10:00:00Z')];
    expect(keys(toTimeline(lines, [narration('n1', '2027-01-01T10:00:00Z', ['a'])]))).toStrictEqual(
      ['event:1', 'narration:n1:0'],
    );
  });

  test('puts the narrations older than the record first and the newer ones last', () => {
    const lines = [line(1, '2027-01-01T10:00:00Z')];
    const entries = toTimeline(lines, [
      narration('late', '2027-01-01T11:00:00Z', ['c']),
      narration('early', '2027-01-01T09:00:00Z', ['a']),
    ]);
    expect(keys(entries)).toStrictEqual(['narration:early:0', 'event:1', 'narration:late:0']);
  });

  test('keeps the blocks of a narration in order, and a speech with the name of who speaks', () => {
    const entries = toTimeline(
      [],
      [
        {
          id: 'n1',
          blocks: [
            { kind: 'narration', text: 'La puerta se abre.' },
            { kind: 'speech', speakerId: 't1', text: 'Pasad.' },
            { kind: 'speech', speakerId: 'zz', text: 'Quién va.' },
          ],
          names: { t1: 'Mara' },
          edited: true,
          createdAt: '2027-01-01T10:00:00Z',
        },
      ],
    );
    expect(
      entries.map(({ key, line: entry }) => [
        key,
        entry.kind,
        entry.who,
        'text' in entry ? entry.text : null,
      ]),
    ).toStrictEqual([
      ['narration:n1:0', 'narration', 'Narración', 'La puerta se abre.'],
      ['narration:n1:1', 'speech', 'Mara', 'Pasad.'],
      ['narration:n1:2', 'speech', 'alguien', 'Quién va.'],
    ]);
    expect(entries.map(({ line: entry }) => entry.by)).toStrictEqual([
      { actor: { kind: 'ai_gm' } },
      { actor: { kind: 'ai_gm' }, tokenId: 't1' },
      { actor: { kind: 'ai_gm' }, tokenId: 'zz' },
    ]);
  });
});

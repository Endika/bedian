import { describe, expect, test } from 'vitest';
import type { ChatLine } from '../../../src/application/gamelog/chatLines';
import type { ChatItem } from '../../../src/application/gamelog/days';
import { foldRuns, holds } from '../../../src/application/gamelog/runs';

const base = { who: 'Ana', createdAt: '', by: { actor: { kind: 'ai_gm' } } } as const;
const item = (seq: number, line: object): Extract<ChatItem, { kind: 'line' }> => ({
  kind: 'line',
  key: `event:${seq}`,
  entry: { key: `event:${seq}`, line: { ...base, seq, ...line } as ChatLine },
});
const told = (seq: number) => item(seq, { kind: 'narration', text: 'Cae la noche.' });
const result = (seq: number, gist: string | undefined = 'falla') =>
  item(seq, { kind: 'combat', subject: 'seen', text: 'ataca', gist });
const round = (seq: number) => item(seq, { kind: 'combat', subject: 'none', text: 'Asalto 2' });
const day: ChatItem = { kind: 'day', key: 'day:1', label: 'Hoy' };

describe('the runs of a fight', () => {
  test('put together what comes in a row, whose turn it is too, and leave the rest alone', () => {
    const [a, b, c, d, e, f] = [told(1), result(2), result(3, ''), told(4), round(5), result(6)];
    expect(foldRuns([day, a, b, c, d, e, f])).toStrictEqual([
      day,
      a,
      { kind: 'run', key: 'run:event:2', entries: [b.entry, c.entry] },
      d,
      e,
      { kind: 'run', key: 'run:event:6', entries: [f.entry] },
    ]);
  });

  test('do not go on from one day to the next', () => {
    const [a, b] = [result(1), result(2)];
    expect(foldRuns([a, day, b]).map(({ kind }) => kind)).toStrictEqual(['run', 'day', 'run']);
  });

  test('hold the lines that are in them', () => {
    const [run, line, separator] = foldRuns([result(1), result(2), told(3), day]);
    expect([1, 2, 3].map((seq) => holds(run as never, seq))).toStrictEqual([true, true, false]);
    expect([2, 3].map((seq) => holds(line as never, seq))).toStrictEqual([false, true]);
    expect(holds(separator as never, 3)).toBe(false);
  });
});

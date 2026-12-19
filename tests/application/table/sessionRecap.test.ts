import { describe, expect, test } from 'vitest';
import type { GameSession, SummaryState } from '../../../src/application/table/SessionGateway';
import {
  createRecapMemory,
  listedSessions,
  recapOf,
} from '../../../src/application/table/sessionRecap';
import { bareSession } from '../../fakes/fakeSessions';

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';

const closed = (
  number: number,
  state: SummaryState = 'ready',
  summary: string | null = `Resumen ${number}.`,
  over: Partial<GameSession> = {},
): GameSession =>
  bareSession({
    id: `s${number}`,
    number,
    startedAt: `2026-12-${String(number).padStart(2, '0')}T20:00:00Z`,
    endedAt: `2026-12-${String(number).padStart(2, '0')}T22:00:00Z`,
    summaryState: state,
    summary,
    ...over,
  });
const open = (number: number) =>
  bareSession({ id: `s${number}`, number, startedAt: '2026-12-19T20:00:00Z', endedAt: null });

const never = () => false;

describe('the sessions as the table lists them', () => {
  test('are the closed ones, the newest first, with the summary for the group', () => {
    expect(listedSessions([closed(1), closed(3), open(4), closed(2)])).toStrictEqual([
      { number: 3, startedAt: '2026-12-03T20:00:00Z', summary: 'Resumen 3.' },
      { number: 2, startedAt: '2026-12-02T20:00:00Z', summary: 'Resumen 2.' },
      { number: 1, startedAt: '2026-12-01T20:00:00Z', summary: 'Resumen 1.' },
    ]);
  });

  test('have no summary until it is written, and never say why not', () => {
    const listed = listedSessions([
      closed(1, 'pending', 'a medias'),
      closed(2, 'failed', 'a medias', { summaryReason: 'timeout' }),
      closed(3, 'empty', null),
      closed(4, 'ready', null),
    ]);
    expect(listed.map((session) => session.summary)).toStrictEqual([null, null, null, null]);
    expect(JSON.stringify(listed)).not.toContain('timeout');
  });

  test('are none when none has closed', () => {
    expect(listedSessions([])).toStrictEqual([]);
    expect(listedSessions([open(1)])).toStrictEqual([]);
  });
});

describe('what the table recalls on opening', () => {
  test('is the session that closed last, with its summary for the group', () => {
    expect(recapOf([closed(1), closed(2), open(3)], never)).toStrictEqual({
      number: 2,
      startedAt: '2026-12-02T20:00:00Z',
      summary: 'Resumen 2.',
    });
  });

  test('is nothing when no session has closed', () => {
    expect(recapOf([], never)).toBeNull();
    expect(recapOf([open(1)], never)).toBeNull();
  });

  test.each([
    ['pending', null],
    ['failed', null],
    ['empty', null],
    ['ready', null],
    ['pending', 'a medias'],
    ['failed', 'a medias'],
  ] as const)('is nothing while the summary of the last one is %s with %s', (state, summary) => {
    expect(recapOf([closed(1), closed(2, state, summary)], never)).toBeNull();
  });

  test('is never an earlier session in place of the last', () => {
    expect(recapOf([closed(1), closed(2, 'failed')], never)).toBeNull();
  });

  test('is nothing once the person has read it, and asks about that session only', () => {
    const asked: number[] = [];
    const sessions = [closed(1), closed(2)];
    expect(
      recapOf(sessions, (number) => {
        asked.push(number);
        return true;
      }),
    ).toBeNull();
    expect(asked).toStrictEqual([2]);
    expect(recapOf(sessions, (number) => number === 1)).not.toBeNull();
  });
});

describe('what a browser remembers of the recaps', () => {
  const storage = () => {
    const held = new Map<string, string>();
    return {
      held,
      api: {
        getItem: (key: string) => held.get(key) ?? null,
        setItem: (key: string, value: string) => void held.set(key, value),
      } as unknown as Storage,
    };
  };

  test('has seen nothing at first, then up to the session it was told of', () => {
    const { api, held } = storage();
    const memory = createRecapMemory(api, CAMPAIGN);
    expect(memory.isSeen(1)).toBe(false);
    memory.see(2);
    expect([...held.entries()]).toStrictEqual([[`bedian:session-recap:${CAMPAIGN}`, '2']]);
    expect(memory.isSeen(1)).toBe(true);
    expect(memory.isSeen(2)).toBe(true);
    expect(memory.isSeen(3)).toBe(false);
  });

  test('keeps each table apart', () => {
    const { api } = storage();
    createRecapMemory(api, CAMPAIGN).see(5);
    expect(createRecapMemory(api, 'other').isSeen(1)).toBe(false);
  });

  test('has seen nothing of what it cannot read', () => {
    const { api, held } = storage();
    held.set(`bedian:session-recap:${CAMPAIGN}`, 'not a number');
    expect(createRecapMemory(api, CAMPAIGN).isSeen(1)).toBe(false);
  });

  test('forgets without failing when there is no storage or it refuses', () => {
    const none = createRecapMemory(null, CAMPAIGN);
    none.see(1);
    expect(none.isSeen(1)).toBe(false);
    const refusing = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('full');
      },
    } as unknown as Storage;
    const memory = createRecapMemory(refusing, CAMPAIGN);
    expect(() => memory.see(1)).not.toThrow();
    expect(memory.isSeen(1)).toBe(false);
  });
});

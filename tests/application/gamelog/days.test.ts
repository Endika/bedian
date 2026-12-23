import { describe, expect, test } from 'vitest';
import type { ChatLine } from '../../../src/application/gamelog/chatLines';
import { dayLabel, fullStamp, sessionLabel, withDays } from '../../../src/application/gamelog/days';
import type { TimelineEntry } from '../../../src/application/gamelog/timeline';

const NOW = new Date('2026-12-17T12:00:00Z');
const MADRID = 'Europe/Madrid';

const entry = (seq: number, createdAt: string): TimelineEntry => ({
  key: `event:${seq}`,
  line: {
    seq,
    who: 'Ana',
    createdAt,
    by: { actor: { kind: 'person', userId: 'ana' } },
    kind: 'action',
    text: 'x',
  } satisfies ChatLine,
});

describe('dayLabel', () => {
  test.each([['2025-12-16T10:00:00Z', '16 de diciembre de 2025']])(
    'names %s as %s',
    (iso, label) => {
      expect(dayLabel(iso, NOW, 'UTC')).toBe(label);
    },
  );
});

describe('withDays', () => {
  test('is empty with no lines', () => {
    expect(withDays([], NOW, 'UTC')).toStrictEqual([]);
  });

  test('opens with a separator and adds one at each change of day', () => {
    const lines = [
      entry(1, '2026-12-15T10:00:00Z'),
      entry(2, '2026-12-15T11:00:00Z'),
      entry(3, '2026-12-16T09:00:00Z'),
      entry(4, '2026-12-17T09:00:00Z'),
    ];
    expect(
      withDays(lines, NOW, 'UTC').map((item) => (item.kind === 'day' ? item.label : item.key)),
    ).toStrictEqual(['15 de diciembre', 'event:1', 'event:2', 'Ayer', 'event:3', 'Hoy', 'event:4']);
  });

  test('keys a separator by its day and a line by its own key', () => {
    const [day, line] = withDays([entry(1, '2026-12-17T09:00:00Z')], NOW, 'UTC');
    expect(day).toStrictEqual({ kind: 'day', key: 'day:2026-12-17', label: 'Hoy' });
    expect(line).toStrictEqual({
      kind: 'line',
      key: 'event:1',
      entry: entry(1, '2026-12-17T09:00:00Z'),
    });
  });
});

describe('fullStamp', () => {
  test('gives the date and the time of the zone', () => {
    expect(fullStamp('2026-12-16T19:45:00Z', MADRID)).toBe('16 de diciembre de 2026, 20:45');
  });
});

describe('sessionLabel', () => {
  const line = (step: 'start' | 'end', number: number, createdAt: string) => ({
    step,
    number,
    createdAt,
  });

  test('names where a session starts with its number and the date', () => {
    expect(sessionLabel(line('start', 3, '2026-12-19T20:00:00Z'), NOW, 'UTC')).toBe(
      'Sesión 3 · 19 de diciembre',
    );
  });

  test('names where it ends with its number only', () => {
    expect(sessionLabel(line('end', 3, '2026-12-19T22:00:00Z'), NOW, 'UTC')).toBe(
      'Fin de la sesión 3',
    );
  });

  test('compares the years in the zone given, for the line and for now alike', () => {
    const far = 'Pacific/Kiritimati';
    const evening = line('start', 5, '2026-12-31T08:00:00Z');
    expect(sessionLabel(evening, new Date('2026-12-31T12:00:00Z'), far)).toBe(
      'Sesión 5 · 31 de diciembre de 2026',
    );
    const morning = line('start', 6, '2026-12-31T20:00:00Z');
    expect(sessionLabel(morning, new Date('2027-06-01T12:00:00Z'), far)).toBe(
      'Sesión 6 · 1 de enero',
    );
  });
});

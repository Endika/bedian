import { describe, expect, test } from 'vitest';
import type { ChatLine } from '../../../src/application/gamelog/chatLines';
import { dayLabel, fullStamp, withDays } from '../../../src/application/gamelog/days';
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
  test.each([
    ['2026-12-17T08:00:00Z', 'Hoy'],
    ['2026-12-16T23:30:00Z', 'Ayer'],
    ['2026-12-15T10:00:00Z', '15 de diciembre'],
    ['2026-01-02T10:00:00Z', '2 de enero'],
    ['2025-12-16T10:00:00Z', '16 de diciembre de 2025'],
  ])('names %s as %s', (iso, label) => {
    expect(dayLabel(iso, NOW, 'UTC')).toBe(label);
  });

  test('counts the days in the time zone given', () => {
    expect(dayLabel('2026-12-16T23:30:00Z', NOW, MADRID)).toBe('Hoy');
    expect(dayLabel('2026-12-16T23:30:00Z', NOW, 'UTC')).toBe('Ayer');
  });

  test('knows yesterday across a month and a year', () => {
    expect(dayLabel('2026-11-30T10:00:00Z', new Date('2026-12-01T10:00:00Z'), 'UTC')).toBe('Ayer');
    expect(dayLabel('2025-12-31T10:00:00Z', new Date('2026-01-01T10:00:00Z'), 'UTC')).toBe('Ayer');
  });

  test('uses the zone of the machine when none is given', () => {
    expect(dayLabel(NOW.toISOString(), NOW)).toBe('Hoy');
  });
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

  test('changes day at midnight of the zone, not of UTC', () => {
    const lines = [entry(1, '2026-12-16T22:30:00Z'), entry(2, '2026-12-16T23:30:00Z')];
    const labels = withDays(lines, NOW, MADRID).filter((item) => item.kind === 'day');
    expect(labels.map((item) => item.label)).toStrictEqual(['Ayer', 'Hoy']);
  });
});

describe('fullStamp', () => {
  test('gives the date and the time of the zone', () => {
    expect(fullStamp('2026-12-16T19:45:00Z', MADRID)).toBe('16 de diciembre de 2026, 20:45');
  });

  test('uses the zone of the machine when none is given', () => {
    expect(fullStamp('2026-12-16T19:45:00Z')).toMatch(/^16 de diciembre de 2026, \d\d:45$/);
  });
});

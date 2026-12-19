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

  test('adds the year when it is not this one', () => {
    expect(sessionLabel(line('start', 1, '2025-12-19T20:00:00Z'), NOW, 'UTC')).toBe(
      'Sesión 1 · 19 de diciembre de 2025',
    );
    expect(sessionLabel(line('start', 1, '2027-01-02T20:00:00Z'), NOW, 'UTC')).toBe(
      'Sesión 1 · 2 de enero de 2027',
    );
  });

  test('gives the date of the zone of the reader, and of the machine when none is given', () => {
    const late = line('start', 2, '2026-12-19T23:30:00Z');
    expect(sessionLabel(late, NOW, 'UTC')).toBe('Sesión 2 · 19 de diciembre');
    expect(sessionLabel(late, NOW, MADRID)).toBe('Sesión 2 · 20 de diciembre');
    expect(sessionLabel(line('start', 2, NOW.toISOString()), NOW)).toMatch(/^Sesión 2 · 17 de dic/);
  });

  test('counts the year in the zone of the reader', () => {
    const newYear = line('start', 4, '2026-12-31T23:30:00Z');
    expect(sessionLabel(newYear, new Date('2026-12-31T23:40:00Z'), 'UTC')).toBe(
      'Sesión 4 · 31 de diciembre',
    );
    expect(sessionLabel(newYear, new Date('2026-12-31T23:40:00Z'), MADRID)).toBe(
      'Sesión 4 · 1 de enero',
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

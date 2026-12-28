import { describe, expect, test } from 'vitest';
import { percentSpent, spendWindows } from '../../../src/domain/ai/allowance';

const iso = (dates: readonly Date[]) => dates.map((date) => date.toISOString());

describe('the windows the spend is counted in', () => {
  test('are the day and the month in UTC, over the end of a year too', () => {
    const { day, month } = spendWindows(new Date('2026-12-31T23:30:00.000Z'));
    expect(iso(day)).toStrictEqual(['2026-12-31T00:00:00.000Z', '2027-01-01T00:00:00.000Z']);
    expect(iso(month)).toStrictEqual(['2026-12-01T00:00:00.000Z', '2027-01-01T00:00:00.000Z']);
  });
});

describe('how much is spent, of 100', () => {
  test.each([
    [0, 0],
    [1, 1],
    [700, 35],
    [1950, 98],
    [1951, 100],
    [2500, 100],
  ])('with %i spent of 2000 and turns of 50, %i', (spent, percent) => {
    expect(percentSpent(spent, 2000, 50)).toBe(percent);
  });

  test('never says everything while a turn fits', () => {
    expect(percentSpent(1999, 2000, 1)).toBe(99);
  });
});

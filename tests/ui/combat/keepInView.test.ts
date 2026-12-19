import { describe, expect, test } from 'vitest';
import { scrollToShow } from '../../../src/ui/combat/keepInView';

describe('scrolling a list to show a row', () => {
  test('stays where it is when the row is inside', () => {
    expect(scrollToShow(100, 200, 150, 40)).toBe(100);
    expect(scrollToShow(100, 200, 100, 40)).toBe(100);
    expect(scrollToShow(100, 200, 260, 40)).toBe(100);
  });

  test('goes up to the row when it is above', () => {
    expect(scrollToShow(100, 200, 60, 40)).toBe(60);
  });

  test('goes down just enough when the row is below', () => {
    expect(scrollToShow(100, 200, 280, 40)).toBe(120);
    expect(scrollToShow(0, 200, 201, 40)).toBe(41);
  });
});

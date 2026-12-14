import { describe, expect, test } from 'vitest';
import { arrowPan, PAN_STEP } from '../../../../src/application/board/table/arrowPan';

describe('panning with the arrows', () => {
  test('the map goes the other way from the arrow, by one step', () => {
    expect(arrowPan('ArrowLeft')).toStrictEqual({ dx: PAN_STEP, dy: 0 });
    expect(arrowPan('ArrowRight')).toStrictEqual({ dx: -PAN_STEP, dy: 0 });
    expect(arrowPan('ArrowUp')).toStrictEqual({ dx: 0, dy: PAN_STEP });
    expect(arrowPan('ArrowDown')).toStrictEqual({ dx: 0, dy: -PAN_STEP });
  });

  test('the step is a real distance', () => {
    expect(PAN_STEP).toBe(64);
  });

  test('other keys do not pan', () => {
    expect(arrowPan('a')).toBeNull();
    expect(arrowPan('Enter')).toBeNull();
  });
});

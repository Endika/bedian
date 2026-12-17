import { expect, test } from 'vitest';
import { ADVANCE_ACTION } from '../../../../src/domain/campaign/turn/turnRequest';

test('the action that goes a step on is called advance', () => {
  expect(ADVANCE_ACTION).toBe('advance');
});

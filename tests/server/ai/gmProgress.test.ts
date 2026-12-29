import { expect, test } from 'vitest';
import { doingAfter } from '../../../src/server/ai/gmProgress';

const calls = (...names: string[]) => names.map((name) => ({ name }));

test.each([
  [null, 'reading'],
  [calls(), 'telling'],
  [calls('move_token'), 'moving'],
  [calls('go_to_place'), 'travelling'],
  [calls('search'), 'looking'],
  [calls('reveal'), 'looking'],
  [calls('touch'), 'looking'],
  [calls('start_combat'), 'fighting'],
  [calls('attack'), 'fighting'],
  [calls('end_turn'), 'fighting'],
  [calls('end_combat'), 'fighting'],
  [calls('move_token', 'heal'), 'resolving'],
  [calls('toString'), 'resolving'],
] as const)('after %j the game master is %s', (sent, doing) => {
  expect(doingAfter(sent)).toBe(doing);
});

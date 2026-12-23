import { expect, test } from 'vitest';
import { rollOrReveal } from '../../../src/server/dice/rollOrReveal';

test('only a body that says exactly reveal reveals; anything else rolls', async () => {
  const asked: unknown[] = [];
  const handle = rollOrReveal({
    roll: async (userId, body) => {
      asked.push(['roll', userId, body]);
      return { ok: true };
    },
    reveal: async (userId, body) => {
      asked.push(['reveal', userId, body]);
      return { ok: false, error: 'conflict' };
    },
  });
  expect(await handle('ana', { action: 'reveal' })).toStrictEqual({ ok: false, error: 'conflict' });
  for (const body of [null, ['reveal'], { action: 'Reveal' }, {}]) {
    expect(await handle('ana', body)).toStrictEqual({ ok: true });
  }
  expect(asked).toStrictEqual([
    ['reveal', 'ana', { action: 'reveal' }],
    ['roll', 'ana', null],
    ['roll', 'ana', ['reveal']],
    ['roll', 'ana', { action: 'Reveal' }],
    ['roll', 'ana', {}],
  ]);
});

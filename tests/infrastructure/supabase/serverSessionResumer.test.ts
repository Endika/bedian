import { expect, test } from 'vitest';
import { createServerSessionResumer } from '../../../src/infrastructure/supabase/serverSessionResumer';

test('asks the database to open the next session of the table', async () => {
  const calls: unknown[] = [];
  await createServerSessionResumer({
    rpc: async (fn, args) => calls.push({ fn, args }),
  }).resume('c1');
  expect(calls).toStrictEqual([{ fn: 'session_resume', args: { p_campaign: 'c1' } }]);
});

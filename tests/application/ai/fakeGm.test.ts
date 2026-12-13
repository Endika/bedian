import { expect, test } from 'vitest';
import { createFakeGm } from '../../fakes/fakeGm';

test('the fake answers in order, records the requests and then falls quiet', async () => {
  const gm = createFakeGm([{ ok: false, error: 'timeout' }]);
  const request = { campaignId: 'c', boardId: 'b' };
  expect(await gm.takeTurn(request)).toStrictEqual({ ok: false, error: 'timeout' });
  const quiet = await gm.takeTurn({ ...request, input: 'x' });
  expect(quiet.ok && quiet.value.blocks).toStrictEqual([
    { kind: 'narration', text: 'The scene falls quiet.' },
  ]);
  expect(gm.requests).toStrictEqual([request, { ...request, input: 'x' }]);
});

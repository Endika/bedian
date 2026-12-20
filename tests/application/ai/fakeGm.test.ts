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

test('the fake opens the story with its answer and records the campaigns', async () => {
  const gm = createFakeGm([], { ok: false, error: 'already_begun' });
  expect(await gm.openStory('c1')).toStrictEqual({ ok: false, error: 'already_begun' });
  expect(await createFakeGm().openStory('c2')).toStrictEqual({ ok: true, value: { narrated: 1 } });
  expect(gm.opened).toStrictEqual(['c1']);
});

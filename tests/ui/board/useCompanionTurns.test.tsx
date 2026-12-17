import { act, cleanup, render } from '@testing-library/preact';
import { afterEach, expect, test } from 'vitest';
import type { Services } from '../../../src/application/services';
import { useCompanionTurns } from '../../../src/ui/board/useCompanionTurns';
import { ServicesProvider } from '../../../src/ui/services/ServicesProvider';
import { createFakeGm } from '../../fakes/fakeGm';

afterEach(cleanup);

const ADA = { id: 'c0000000-0000-4000-8000-0000000000a1', name: 'Ada' };

function mount(boardId: string | null) {
  const gm = createFakeGm();
  const seen: { play: ReturnType<typeof useCompanionTurns>['play'] | null } = { play: null };
  function Probe() {
    seen.play = useCompanionTurns({ campaignId: 'c', boardId }).play;
    return null;
  }
  render(
    <ServicesProvider services={{ gm } as unknown as Services}>
      <Probe />
    </ServicesProvider>,
  );
  return { gm, play: (who: (typeof ADA)[]) => act(async () => seen.play?.(who)) };
}

test('asks nothing of a companion while there is no board for the group', async () => {
  const { gm, play } = mount(null);
  await play([ADA]);
  expect(gm.companionRequests).toHaveLength(0);
});

test('asks nothing when nobody is asked for', async () => {
  const { gm, play } = mount('b0000000-0000-4000-8000-00000000000a');
  await play([]);
  expect(gm.companionRequests).toHaveLength(0);
});

test('asks the companion asked for, on the board of the group', async () => {
  const { gm, play } = mount('b0000000-0000-4000-8000-00000000000a');
  await play([ADA]);
  expect(gm.companionRequests).toHaveLength(1);
  expect(gm.companionRequests[0]?.companionId).toBe(ADA.id);
});

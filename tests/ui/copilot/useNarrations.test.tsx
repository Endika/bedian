import { act, cleanup, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, test } from 'vitest';
import type { GameEvent } from '../../../src/application/gamelog/GameEvent';
import type { Services } from '../../../src/application/services';
import { useNarrations } from '../../../src/ui/copilot/useNarrations';
import { ServicesProvider } from '../../../src/ui/services/ServicesProvider';
import { createFakeCopilot } from '../../fakes/fakeCopilot';
import { createFakeTableEvents } from '../../fakes/fakeTableEvents';

afterEach(cleanup);

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
const BOARD = 'b0000000-0000-4000-8000-000000000001';

function Probe({ recorded = [] }: { recorded?: readonly GameEvent[] }) {
  const { waiting, thinking } = useNarrations(CAMPAIGN, recorded);
  return (
    <p>
      {thinking ? 'pensando' : 'quieto'}:{waiting.map((narration) => narration.id).join(',')}
    </p>
  );
}

const mount = (copilot: ReturnType<typeof createFakeCopilot>, recorded?: readonly GameEvent[]) => {
  const events = createFakeTableEvents();
  render(
    <ServicesProvider services={{ copilot, tableEvents: events } as unknown as Services}>
      <Probe {...(recorded ? { recorded } : {})} />
    </ServicesProvider>,
  );
  return events;
};

const narration = (id: string, createdAt: string) => ({
  id,
  blocks: [{ kind: 'narration' as const, text: id }],
  names: {},
  edited: false,
  createdAt,
});

const refresh = () =>
  act(async () => {
    document.dispatchEvent(new Event('visibilitychange'));
  });

describe('what the gm told the table', () => {
  test('is nothing while there is nothing to tell', async () => {
    const copilot = createFakeCopilot();
    mount(copilot);
    await waitFor(() => expect(copilot.calls).toContain('narrations'));
    expect(screen.getByText('quieto:')).toBeTruthy();
  });

  test('says a proposal is on its way while one waits, and stops when it is decided', async () => {
    const copilot = createFakeCopilot();
    await copilot.ask({ campaignId: CAMPAIGN, boardId: BOARD });
    mount(copilot);
    expect(await screen.findByText('pensando:')).toBeTruthy();
    await copilot.discard('p1');
    await refresh();
    await waitFor(() => expect(screen.getByText('quieto:')).toBeTruthy());
  });

  test('keeps what was published, and leaves out what the record already has', async () => {
    const copilot = createFakeCopilot();
    copilot.narrations_ = [
      narration('n2', '2027-05-31T10:02:00.5+00:00'),
      narration('n1', '2027-04-10T10:01:00+00:00'),
    ];
    mount(copilot, [
      {
        seq: 4,
        actor: { kind: 'person', userId: 'ana' },
        visibility: 'all',
        createdAt: '2027-05-31T10:02:00.5+00:00',
        content: { kind: 'narration', text: 'n2', speaker: null },
      },
    ]);
    expect(await screen.findByText('quieto:n1')).toBeTruthy();
  });

  test('a list that cannot be read leaves things as they were', async () => {
    const copilot = createFakeCopilot();
    copilot.narrations = async () => ({ ok: false, error: 'network' });
    copilot.waiting = async () => ({ ok: false, error: 'network' });
    mount(copilot);
    await refresh();
    expect(screen.getByText('quieto:')).toBeTruthy();
  });

  test('reads the narrations as soon as the table says there is a new one', async () => {
    const copilot = createFakeCopilot();
    const events = mount(copilot);
    await waitFor(() => expect(copilot.calls).toContain('narrations'));
    copilot.narrations_ = [narration('n1', '2027-04-10T10:01:00+00:00')];
    act(() => events.emit(CAMPAIGN, { kind: 'narrations' }));
    expect(await screen.findByText('quieto:n1')).toBeTruthy();
  });

  test('reads them all again when the connection comes back', async () => {
    const copilot = createFakeCopilot();
    const events = mount(copilot);
    await waitFor(() => expect(copilot.calls).toContain('narrations'));
    copilot.narrations_ = [narration('n1', '2027-04-10T10:01:00+00:00')];
    act(() => events.setLink(CAMPAIGN, 'live'));
    act(() => events.setLink(CAMPAIGN, 'down'));
    act(() => events.setLink(CAMPAIGN, 'live'));
    expect(await screen.findByText('quieto:n1')).toBeTruthy();
  });
});

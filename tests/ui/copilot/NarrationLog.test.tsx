import { act, cleanup, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, describe, expect, test } from 'vitest';
import type { GameEvent } from '../../../src/application/gamelog/GameEvent';
import type { Services } from '../../../src/application/services';
import { NarrationLog } from '../../../src/ui/copilot/NarrationLog';
import { ServicesProvider } from '../../../src/ui/services/ServicesProvider';
import { createFakeCopilot } from '../../fakes/fakeCopilot';
import { createFakeTableEvents } from '../../fakes/fakeTableEvents';

afterEach(cleanup);

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
const BOARD = 'b0000000-0000-4000-8000-000000000001';

function setup(isGm: boolean) {
  const copilot = createFakeCopilot();
  render(
    <ServicesProvider
      services={{ copilot, tableEvents: createFakeTableEvents() } as unknown as Services}
    >
      <NarrationLog campaignId={CAMPAIGN} isGm={isGm} recorded={[]} />
    </ServicesProvider>,
  );
  return copilot;
}

const refresh = () =>
  act(async () => {
    document.dispatchEvent(new Event('visibilitychange'));
  });

describe('the narration of the table', () => {
  test('shows nothing while there is nothing to tell', async () => {
    const copilot = setup(false);
    await waitFor(() => expect(copilot.calls).toContain('narrations'));
    expect(screen.queryByRole('region')).toBeNull();
  });

  test('tells a player that the master is thinking while a proposal waits, and stops when it is decided', async () => {
    const copilot = createFakeCopilot();
    await copilot.ask({ campaignId: CAMPAIGN, boardId: BOARD });
    render(
      <ServicesProvider
        services={{ copilot, tableEvents: createFakeTableEvents() } as unknown as Services}
      >
        <NarrationLog campaignId={CAMPAIGN} isGm={false} recorded={[]} />
      </ServicesProvider>,
    );
    expect((await screen.findByRole('status')).textContent).toBe('El máster está pensando…');
    await copilot.discard('p1');
    await refresh();
    await waitFor(() => expect(screen.queryByRole('region')).toBeNull());
  });

  test('does not tell the gm, who is the one looking at the proposal', async () => {
    const copilot = createFakeCopilot();
    await copilot.ask({ campaignId: CAMPAIGN, boardId: BOARD });
    render(
      <ServicesProvider
        services={{ copilot, tableEvents: createFakeTableEvents() } as unknown as Services}
      >
        <NarrationLog campaignId={CAMPAIGN} isGm recorded={[]} />
      </ServicesProvider>,
    );
    await waitFor(() => expect(copilot.calls).toContain('waiting'));
    expect(screen.queryByText('El máster está pensando…')).toBeNull();
    expect(screen.queryByRole('region')).toBeNull();
  });

  test('shows what the gm published, newest first, with the name of whoever speaks', async () => {
    const copilot = createFakeCopilot();
    copilot.narrations_ = [
      {
        id: 'n2',
        blocks: [
          { kind: 'narration', text: 'La puerta se abre.' },
          { kind: 'speech', speakerId: 't1', text: 'Pasad.' },
        ],
        names: { t1: 'Mara' },
        edited: true,
        createdAt: '2027-04-10T10:02:00+00:00',
      },
      {
        id: 'n1',
        blocks: [{ kind: 'speech', speakerId: 'zz', text: 'Quién va.' }],
        names: {},
        edited: false,
        createdAt: '2027-04-10T10:01:00+00:00',
      },
    ];
    render(
      <ServicesProvider
        services={{ copilot, tableEvents: createFakeTableEvents() } as unknown as Services}
      >
        <NarrationLog campaignId={CAMPAIGN} isGm={false} recorded={[]} />
      </ServicesProvider>,
    );
    const log = await screen.findByRole('log', { name: 'Narración' });
    const items = [...log.querySelectorAll('li')].map((item) => item.textContent);
    expect(items).toStrictEqual(['La puerta se abre.Mara: «Pasad.»', 'alguien: «Quién va.»']);
    expect(within(log).getByText('Mara:').tagName).toBe('STRONG');
    expect(screen.getByRole('region', { name: 'Lo que cuenta el máster' })).toBeTruthy();
  });

  test('hides the narrations that the record has, and keeps the older ones', async () => {
    const copilot = createFakeCopilot();
    copilot.narrations_ = [
      {
        id: 'n2',
        blocks: [{ kind: 'narration', text: 'Ya en el registro.' }],
        names: {},
        edited: false,
        createdAt: '2027-05-31T10:02:00.5+00:00',
      },
      {
        id: 'n1',
        blocks: [{ kind: 'narration', text: 'Anterior al registro.' }],
        names: {},
        edited: false,
        createdAt: '2027-04-10T10:01:00+00:00',
      },
    ];
    const recorded: GameEvent[] = [
      {
        seq: 4,
        actor: { kind: 'person', userId: 'ana' },
        visibility: 'all',
        createdAt: '2027-05-31T10:02:00.5+00:00',
        content: { kind: 'narration', text: 'Ya en el registro.', speaker: null },
      },
    ];
    render(
      <ServicesProvider
        services={{ copilot, tableEvents: createFakeTableEvents() } as unknown as Services}
      >
        <NarrationLog campaignId={CAMPAIGN} isGm={false} recorded={recorded} />
      </ServicesProvider>,
    );
    expect(await screen.findByText('Anterior al registro.')).toBeTruthy();
    expect(screen.queryByText('Ya en el registro.')).toBeNull();
  });

  test('shows nothing when the record has all of them', async () => {
    const copilot = createFakeCopilot();
    copilot.narrations_ = [
      {
        id: 'n1',
        blocks: [{ kind: 'narration', text: 'Ya en el registro.' }],
        names: {},
        edited: false,
        createdAt: '2027-05-31T10:02:00+00:00',
      },
    ];
    render(
      <ServicesProvider
        services={{ copilot, tableEvents: createFakeTableEvents() } as unknown as Services}
      >
        <NarrationLog
          campaignId={CAMPAIGN}
          isGm={false}
          recorded={[
            {
              seq: 1,
              actor: { kind: 'person', userId: 'ana' },
              visibility: 'all',
              createdAt: '2027-05-31T10:02:00+00:00',
              content: { kind: 'narration', text: 'x', speaker: null },
            },
          ]}
        />
      </ServicesProvider>,
    );
    await waitFor(() => expect(copilot.calls).toContain('narrations'));
    expect(screen.queryByRole('region')).toBeNull();
  });

  test('a list that cannot be read leaves the log as it was', async () => {
    const copilot = createFakeCopilot();
    copilot.narrations = async () => ({ ok: false, error: 'network' });
    copilot.waiting = async () => ({ ok: false, error: 'network' });
    render(
      <ServicesProvider
        services={{ copilot, tableEvents: createFakeTableEvents() } as unknown as Services}
      >
        <NarrationLog campaignId={CAMPAIGN} isGm={false} recorded={[]} />
      </ServicesProvider>,
    );
    await refresh();
    expect(screen.queryByRole('region')).toBeNull();
  });

  test('reads the narrations as soon as the table says there is a new one', async () => {
    const copilot = createFakeCopilot();
    const events = createFakeTableEvents();
    render(
      <ServicesProvider services={{ copilot, tableEvents: events } as unknown as Services}>
        <NarrationLog campaignId={CAMPAIGN} isGm={false} recorded={[]} />
      </ServicesProvider>,
    );
    await waitFor(() => expect(copilot.calls).toContain('narrations'));
    copilot.narrations_ = [
      {
        id: 'n1',
        blocks: [{ kind: 'narration', text: 'Truena.' }],
        names: {},
        edited: false,
        createdAt: '2027-04-10T10:01:00+00:00',
      },
    ];
    act(() => events.emit(CAMPAIGN, { kind: 'narrations' }));
    expect(await screen.findByText('Truena.')).toBeTruthy();
  });

  test('reads them all again when the connection comes back', async () => {
    const copilot = createFakeCopilot();
    const events = createFakeTableEvents();
    render(
      <ServicesProvider services={{ copilot, tableEvents: events } as unknown as Services}>
        <NarrationLog campaignId={CAMPAIGN} isGm={false} recorded={[]} />
      </ServicesProvider>,
    );
    await waitFor(() => expect(copilot.calls).toContain('narrations'));
    copilot.narrations_ = [
      {
        id: 'n1',
        blocks: [{ kind: 'narration', text: 'Amanece.' }],
        names: {},
        edited: false,
        createdAt: '2027-04-10T10:01:00+00:00',
      },
    ];
    act(() => events.setLink(CAMPAIGN, 'live'));
    act(() => events.setLink(CAMPAIGN, 'down'));
    act(() => events.setLink(CAMPAIGN, 'live'));
    expect(await screen.findByText('Amanece.')).toBeTruthy();
  });
});

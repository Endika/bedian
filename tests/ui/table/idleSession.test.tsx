import { act, cleanup, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, expect, test } from 'vitest';
import type { Services } from '../../../src/application/services';
import { ServicesProvider } from '../../../src/ui/services/ServicesProvider';
import { SessionControl } from '../../../src/ui/table/SessionControl';
import { bareSession, createFakeSessions, type FakeSessions } from '../../fakes/fakeSessions';
import { createFakeTableEvents } from '../../fakes/fakeTableEvents';

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

function mount(fake: FakeSessions, isGm = true, aiRuns = true) {
  const tableEvents = createFakeTableEvents();
  render(
    <ServicesProvider services={{ sessions: fake, tableEvents } as unknown as Services}>
      <SessionControl campaignId={CAMPAIGN} isGm={isGm} aiRuns={aiRuns} />
    </ServicesProvider>,
  );
  return tableEvents;
}

function leftOpen(idle: boolean) {
  const fake = createFakeSessions([
    bareSession({ id: 's1', number: 1, startedAt: '2026-12-01T20:00:00Z', endedAt: null }),
  ]);
  fake.idle = idle;
  return fake;
}

const recap = () => screen.queryByRole('dialog', { name: 'En la última sesión…' });

test('a session nobody closed is closed on coming back, summed up and recalled', async () => {
  const fake = leftOpen(true);
  const { summarise } = fake;
  fake.summarise = async (...args) => {
    Object.assign(fake.sessions[0] as object, {
      summaryState: 'ready',
      summary: 'Se cruzó el vado.',
    });
    return summarise(...args);
  };
  mount(fake);
  await waitFor(() => expect(recap()?.textContent).toContain('Se cruzó el vado.'));
  await waitFor(() =>
    expect(fake.calls).toStrictEqual(['closeIdle', 'list', 'summarise 1 false', 'list']),
  );
});

test('one that was played a while ago goes on', async () => {
  const fake = leftOpen(false);
  mount(fake);
  expect(await screen.findByText('Sesión 1 en curso')).toBeTruthy();
  await act(async () => {});
  expect(fake.calls).toStrictEqual(['closeIdle', 'list']);
});

test.each([
  ['a player', false, true],
  ['who runs the table in person', true, false],
])('%s closes none on opening the table', async (_name, isGm, aiRuns) => {
  const fake = leftOpen(true);
  mount(fake, isGm, aiRuns);
  expect(await screen.findByText('Sesión 1 en curso')).toBeTruthy();
  expect(fake.calls).toStrictEqual(['list']);
});

test('a player who comes in while it is being summed up reads the recap once it is written', async () => {
  const fake = createFakeSessions([
    bareSession({ id: 's1', number: 1, startedAt: '2026-12-01T20:00:00Z', endedAt: 'x' }),
  ]);
  const tableEvents = mount(fake, false);
  await screen.findByRole('button', { name: 'Sesiones' });
  await waitFor(() => expect(tableEvents.watching(CAMPAIGN)).toBe(1));
  expect(recap()).toBeNull();
  Object.assign(fake.sessions[0] as object, { summaryState: 'ready', summary: 'Se cruzó.' });
  tableEvents.emit(CAMPAIGN, { kind: 'sessions' });
  await waitFor(() => expect(recap()?.textContent).toContain('Se cruzó.'));
});

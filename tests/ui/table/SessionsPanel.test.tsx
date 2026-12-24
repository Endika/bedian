import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, describe, expect, test } from 'vitest';
import type { Services } from '../../../src/application/services';
import type { GameSession, SummaryState } from '../../../src/application/table/SessionGateway';
import { ServicesProvider } from '../../../src/ui/services/ServicesProvider';
import { SessionControl } from '../../../src/ui/table/SessionControl';
import { bareSession, createFakeSessions, type FakeSessions } from '../../fakes/fakeSessions';
import { createFakeTableEvents } from '../../fakes/fakeTableEvents';

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
const KEY = `bedian:session-recap:${CAMPAIGN}`;

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const closed = (
  number: number,
  state: SummaryState = 'ready',
  summary: string | null = `Se cruzó el puente ${number}.`,
): GameSession =>
  bareSession({
    id: `s${number}`,
    number,
    startedAt: `2026-12-0${number}T20:00:00Z`,
    endedAt: `2026-12-0${number}T22:00:00Z`,
    summaryState: state,
    summary,
  });

function mount(fake: FakeSessions, isGm = false, tableEvents = createFakeTableEvents()) {
  const view = render(
    <ServicesProvider services={{ sessions: fake, tableEvents } as unknown as Services}>
      <SessionControl key={CAMPAIGN} campaignId={CAMPAIGN} isGm={isGm} aiRuns={false} />
    </ServicesProvider>,
  );
  return { tableEvents, view };
}

const settle = () => act(async () => {});
const LIST = 'Sesiones anteriores';
const BUTTON = { name: 'Sesiones', exact: true };
const recapOf = () => screen.queryByRole('dialog', { name: 'En la última sesión…' });
const listOf = () => screen.queryByRole('dialog', { name: LIST });

describe('opening the table after a closed session', () => {
  test('recalls the last session with its summary for the group, and takes the focus', async () => {
    mount(createFakeSessions([closed(1), closed(2)]));
    const dialog = await screen.findByRole('dialog', { name: 'En la última sesión…' });
    expect(within(dialog).getByText('Sesión 2 · 2 de diciembre')).toBeTruthy();
    expect(within(dialog).getByText('Se cruzó el puente 2.')).toBeTruthy();
    expect(within(dialog).queryByText('Se cruzó el puente 1.')).toBeNull();
    await waitFor(() =>
      expect(document.activeElement).toBe(within(dialog).getByRole('heading', { level: 2 })),
    );
  });

  test('is dismissed with «Entendido» and does not come back when the table is opened again', async () => {
    const fake = createFakeSessions([closed(1)]);
    const first = mount(fake);
    fireEvent.click(await screen.findByRole('button', { name: 'Entendido' }));
    expect(recapOf()).toBeNull();
    expect(localStorage.getItem(KEY)).toBe('1');
    expect(document.activeElement).toBe(screen.getByRole('button', BUTTON));
    first.view.unmount();
    mount(fake);
    await screen.findByRole('button', BUTTON);
    await settle();
    expect(recapOf()).toBeNull();
  });

  test('is dismissed with Escape too', async () => {
    mount(createFakeSessions([closed(1)]));
    fireEvent.keyDown(await screen.findByRole('dialog'), { key: 'Escape' });
    expect(recapOf()).toBeNull();
    expect(localStorage.getItem(KEY)).toBe('1');
  });

  test('other keys leave it open', async () => {
    mount(createFakeSessions([closed(1)]));
    fireEvent.keyDown(await screen.findByRole('dialog'), { key: 'a' });
    expect(recapOf()).not.toBeNull();
  });

  test('comes back for a session that closes later, and only for it', async () => {
    const fake = createFakeSessions([closed(1)]);
    const first = mount(fake);
    fireEvent.click(await screen.findByRole('button', { name: 'Entendido' }));
    first.view.unmount();
    fake.sessions.push(closed(2));
    mount(fake);
    expect(
      (await screen.findByRole('dialog', { name: 'En la última sesión…' })).textContent,
    ).toContain('Se cruzó el puente 2.');
  });

  test('moves on to the list with «Ver todas las sesiones», having read the recap', async () => {
    mount(createFakeSessions([closed(1), closed(2)]));
    fireEvent.click(await screen.findByRole('button', { name: 'Ver todas las sesiones' }));
    expect(recapOf()).toBeNull();
    expect(localStorage.getItem(KEY)).toBe('2');
    const list = screen.getByRole('dialog', { name: LIST });
    await waitFor(() =>
      expect(document.activeElement).toBe(within(list).getByRole('heading', { level: 2 })),
    );
    expect(screen.getByRole('button', BUTTON).getAttribute('aria-expanded')).toBe('true');
  });

  test.each([
    ['is still being written', 'pending'],
    ['failed', 'failed'],
    ['has nothing to say', 'empty'],
  ] as const)('recalls nothing when the summary of the last one %s', async (_name, state) => {
    mount(createFakeSessions([closed(1), closed(2, state, null)]));
    await screen.findByRole('button', BUTTON);
    await settle();
    expect(recapOf()).toBeNull();
  });

  test('recalls nothing while no session has closed, and offers no list', async () => {
    const open = bareSession({
      id: 's1',
      number: 1,
      startedAt: '2026-12-19T20:00:00Z',
      endedAt: null,
    });
    mount(createFakeSessions([open]));
    await screen.findByRole('status');
    await settle();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('button', BUTTON)).toBeNull();
  });

  test('is the same for the game master', async () => {
    mount(createFakeSessions([closed(1)]), true);
    expect(await screen.findByRole('dialog', { name: 'En la última sesión…' })).toBeTruthy();
  });

  test('does not interrupt the table when a session closes while it is open', async () => {
    const fake = createFakeSessions([closed(1)]);
    localStorage.setItem(KEY, '1');
    const { tableEvents } = mount(fake);
    await screen.findByRole('button', BUTTON);
    await waitFor(() => expect(tableEvents.watching(CAMPAIGN)).toBe(1));
    fake.sessions.push(closed(2));
    tableEvents.emit(CAMPAIGN, { kind: 'sessions' });
    await waitFor(() => expect(fake.calls.filter((call) => call === 'list')).toHaveLength(2));
    await settle();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test('is shown again where the browser keeps nothing, and dismissing it does not fail', async () => {
    const real = Object.getOwnPropertyDescriptor(window, 'localStorage') as PropertyDescriptor;
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get: () => {
        throw new Error('blocked');
      },
    });
    try {
      mount(createFakeSessions([closed(1)]));
      fireEvent.click(await screen.findByRole('button', { name: 'Entendido' }));
      expect(recapOf()).toBeNull();
    } finally {
      Object.defineProperty(window, 'localStorage', real);
    }
  });
});

describe('the list of the sessions', () => {
  test('is reached from its button, with the newest first and the summary for the group of each', async () => {
    localStorage.setItem(KEY, '3');
    mount(createFakeSessions([closed(1), closed(2, 'pending', null), closed(3)]));
    const button = await screen.findByRole('button', BUTTON);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(button);
    const list = screen.getByRole('dialog', { name: LIST });
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(
      within(list)
        .getAllByRole('heading', { level: 3 })
        .map((h) => h.textContent),
    ).toStrictEqual([
      'Sesión 3 · 3 de diciembre',
      'Sesión 2 · 2 de diciembre',
      'Sesión 1 · 1 de diciembre',
    ]);
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((li) => li.querySelector('p')?.textContent),
    ).toStrictEqual(['Se cruzó el puente 3.', 'Sin resumen.', 'Se cruzó el puente 1.']);
  });

  test('says nothing of why a summary is missing, to anyone', async () => {
    localStorage.setItem(KEY, '9');
    mount(createFakeSessions([closed(1, 'failed', 'a medias'), closed(2, 'pending', null)]));
    fireEvent.click(await screen.findByRole('button', BUTTON));
    const text = screen.getByRole('dialog').textContent as string;
    expect(text).not.toContain('a medias');
    expect(text).not.toMatch(/fall|error|intent|escribiendo|IA/i);
  });

  test('closes with «Cerrar», with its button and with Escape, giving the focus back', async () => {
    localStorage.setItem(KEY, '1');
    mount(createFakeSessions([closed(1)]));
    const button = await screen.findByRole('button', BUTTON);
    fireEvent.click(button);
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(listOf()).toBeNull();
    expect(document.activeElement).toBe(button);
    fireEvent.click(button);
    fireEvent.click(button);
    expect(listOf()).toBeNull();
    fireEvent.click(button);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(listOf()).toBeNull();
    expect(localStorage.getItem(KEY)).toBe('1');
  });
});

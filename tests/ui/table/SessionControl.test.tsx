import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Services } from '../../../src/application/services';
import type { GameSession, SessionGateway } from '../../../src/application/table/SessionGateway';
import { ServicesProvider } from '../../../src/ui/services/ServicesProvider';
import { SessionControl } from '../../../src/ui/table/SessionControl';
import { bareSession, createFakeSessions, type FakeSessions } from '../../fakes/fakeSessions';
import { createFakeTableEvents } from '../../fakes/fakeTableEvents';

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
});

const closed = (number: number): GameSession =>
  bareSession({
    id: `s${number}`,
    number,
    startedAt: '2026-12-01T20:00:00Z',
    endedAt: '2026-12-01T22:00:00Z',
    summaryState: 'ready',
  });
const open = (number: number): GameSession =>
  bareSession({
    id: `s${number}`,
    number,
    startedAt: '2026-12-19T20:00:00Z',
    endedAt: null,
  });

function mount(sessions: SessionGateway, isGm = true) {
  const tableEvents = createFakeTableEvents();
  const view = render(
    <ServicesProvider services={{ sessions, tableEvents } as unknown as Services}>
      <SessionControl campaignId={CAMPAIGN} isGm={isGm} />
    </ServicesProvider>,
  );
  return { tableEvents, view };
}

const count = (fake: FakeSessions, call: string) =>
  fake.calls.filter((made) => made === call).length;
const settle = () => act(async () => {});
const BEGIN = 'Empezar una sesión';
const CLOSE = 'Cerrar la sesión';

/** Holds the calls of a fake until a test lets one through. */
function gate(fake: FakeSessions) {
  const waiting: (() => void)[] = [];
  fake.hold = () => new Promise<void>((resolve) => waiting.push(resolve));
  return {
    pending: () => waiting.length,
    release: async () => {
      for (const resolve of waiting.splice(0)) resolve();
      await settle();
    },
  };
}

describe('before the sessions are known', () => {
  test.each(['not_ready', 'network'] as const)(
    'says and offers nothing, not even to the game master, while they cannot be read (%s)',
    async (failure) => {
      const fake = createFakeSessions();
      fake.failure = failure;
      const { view } = mount(fake);
      await settle();
      expect(view.container.textContent).toBe('');
      expect(screen.queryByRole('button')).toBeNull();
    },
  );
});

describe('for a player', () => {
  test('says which session is going on', async () => {
    mount(createFakeSessions([closed(1), open(2)]), false);
    expect((await screen.findByRole('status')).textContent).toBe('Sesión 2 en curso');
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toStrictEqual(['Sesiones']);
  });

  test('says nothing, with its place kept for the notice, when none is going on', async () => {
    const fake = createFakeSessions([closed(1)]);
    mount(fake, false);
    await waitFor(() => expect(count(fake, 'list')).toBe(1));
    await settle();
    expect(screen.getByRole('status').textContent).toBe('');
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toStrictEqual(['Sesiones']);
  });

  test('learns that one started or ended as the table says so, and not for other notices', async () => {
    const fake = createFakeSessions();
    const { tableEvents } = mount(fake, false);
    await waitFor(() => expect(tableEvents.watching(CAMPAIGN)).toBe(1));
    await settle();
    const before = count(fake, 'list');
    tableEvents.emit(CAMPAIGN, { kind: 'events' });
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(count(fake, 'list')).toBe(before);
    fake.sessions.push(open(1));
    tableEvents.emit(CAMPAIGN, { kind: 'sessions' });
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Sesión 1 en curso'));
    fake.sessions[0] = closed(1);
    tableEvents.emit(CAMPAIGN, { kind: 'sessions' });
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(''));
  });
});

describe('starting a session', () => {
  test('is a button for the game master that starts it, says so and keeps focus', async () => {
    const fake = createFakeSessions();
    mount(fake);
    const button = await screen.findByRole('button', { name: BEGIN });
    button.focus();
    fireEvent.click(button);
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Sesión 1 en curso'));
    expect(count(fake, 'start')).toBe(1);
    const closing = screen.getByRole('button', { name: CLOSE });
    expect(closing).toBe(button);
    expect(document.activeElement).toBe(closing);
  });

  test('numbers the next one after the ones that ended', async () => {
    mount(createFakeSessions([closed(1), closed(2)]));
    fireEvent.click(await screen.findByRole('button', { name: BEGIN }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Sesión 3 en curso'));
  });

  test('does nothing twice on a double click, and says in words that it is on its way', async () => {
    const fake = createFakeSessions();
    mount(fake);
    const button = await screen.findByRole('button', { name: BEGIN });
    const held = gate(fake);
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(held.pending()).toBe(1));
    expect(count(fake, 'start')).toBe(1);
    expect(button.textContent).toBe('Empezando…');
    expect(button.getAttribute('aria-disabled')).toBe('true');
    await held.release();
    await held.release();
    await waitFor(() => expect(screen.getByRole('button', { name: CLOSE })).toBeTruthy());
    expect(count(fake, 'start')).toBe(1);
    expect(button.getAttribute('aria-disabled')).toBe('false');
  });

  test('says in plain words why it could not, and lets it be tried again', async () => {
    const fake = createFakeSessions();
    mount(fake);
    const button = await screen.findByRole('button', { name: BEGIN });
    fake.failure = 'forbidden';
    fireEvent.click(button);
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Solo quien dirige la mesa puede hacer esto con las sesiones.',
    );
    expect(screen.getByRole('button', { name: BEGIN })).toBe(button);
    expect(button.getAttribute('aria-disabled')).toBe('false');
    fake.failure = null;
    fireEvent.click(button);
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Sesión 1 en curso'));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('keeps the failure in view until the next try begins', async () => {
    const fake = createFakeSessions();
    mount(fake);
    const button = await screen.findByRole('button', { name: BEGIN });
    fake.failure = 'unknown';
    fireEvent.click(button);
    await screen.findByRole('alert');
    fake.failure = null;
    const held = gate(fake);
    fireEvent.click(button);
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    await held.release();
  });
});

describe('closing a session', () => {
  async function opened(sessions = [closed(1), open(2)]) {
    const fake = createFakeSessions(sessions);
    mount(fake);
    const button = await screen.findByRole('button', { name: CLOSE });
    button.focus();
    return { fake, button };
  }

  test('asks first, says what happens to a combat, and puts the safe answer first', async () => {
    const { fake, button } = await opened();
    fireEvent.click(button);
    const dialog = await screen.findByRole('alertdialog', { name: '¿Cerrar la sesión 2?' });
    expect(dialog.textContent).toContain(
      'Si hay un combate en marcha, se queda como está y sigue en la próxima sesión.',
    );
    expect(dialog.textContent).toContain('Se anotará en el chat para toda la mesa.');
    expect(document.activeElement).toBe(
      within(dialog).getByRole('button', { name: 'Seguir jugando' }),
    );
    expect(count(fake, 'end')).toBe(0);
  });

  test('keeps the session when the question is not confirmed, and gives focus back', async () => {
    const { fake, button } = await opened();
    fireEvent.click(button);
    fireEvent.click(await screen.findByRole('button', { name: 'Seguir jugando' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(count(fake, 'end')).toBe(0);
    expect(screen.getByRole('status').textContent).toBe('Sesión 2 en curso');
    expect(document.activeElement).toBe(button);
  });

  test('closes it once confirmed, and focus is back on the same button', async () => {
    const { fake, button } = await opened();
    fireEvent.click(button);
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: CLOSE }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(''));
    expect(count(fake, 'end')).toBe(1);
    expect(screen.getByRole('button', { name: BEGIN })).toBe(button);
    expect(document.activeElement).toBe(button);
  });

  test('does nothing twice when the confirmation is clicked twice', async () => {
    const { fake, button } = await opened();
    fireEvent.click(button);
    const confirm = within(await screen.findByRole('alertdialog')).getByRole('button', {
      name: CLOSE,
    });
    const held = gate(fake);
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    await waitFor(() => expect(held.pending()).toBe(1));
    expect(count(fake, 'end')).toBe(1);
    expect(confirm.hasAttribute('disabled')).toBe(true);
    await held.release();
    await held.release();
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(count(fake, 'end')).toBe(1);
  });

  test('says in the question why it could not close, keeps it open, and closes on the next try', async () => {
    const { fake, button } = await opened();
    fireEvent.click(button);
    const dialog = await screen.findByRole('alertdialog');
    fake.failure = 'network';
    fireEvent.click(within(dialog).getByRole('button', { name: CLOSE }));
    const error = await within(dialog).findByRole('alert');
    expect(error.textContent).toMatch(/cuervos mensajeros/);
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    fake.failure = null;
    fireEvent.click(within(dialog).getByRole('button', { name: CLOSE }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('');
  });

  test('forgets the failure when the question is cancelled', async () => {
    const { fake, button } = await opened();
    fireEvent.click(button);
    const dialog = await screen.findByRole('alertdialog');
    fake.failure = 'unknown';
    fireEvent.click(within(dialog).getByRole('button', { name: CLOSE }));
    await within(dialog).findByRole('alert');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Seguir jugando' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(screen.queryByRole('alert')).toBeNull();
    fake.failure = null;
    fireEvent.click(button);
    expect(await screen.findByRole('alertdialog')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('drops the question when the session ends elsewhere, and does not bring it back for the next one', async () => {
    const fake = createFakeSessions([open(2)]);
    const { tableEvents } = mount(fake);
    fireEvent.click(await screen.findByRole('button', { name: CLOSE }));
    await screen.findByRole('alertdialog');
    fake.sessions[0] = closed(2);
    tableEvents.emit(CAMPAIGN, { kind: 'sessions' });
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    fake.sessions.push(open(3));
    tableEvents.emit(CAMPAIGN, { kind: 'sessions' });
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Sesión 3 en curso'));
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});

describe('keeping up with the table', () => {
  test('keeps the newest answer when an older one arrives late', async () => {
    const answers: ((value: GameSession[]) => void)[] = [];
    const slow: SessionGateway = {
      ...createFakeSessions(),
      list: () =>
        new Promise((resolve) => {
          answers.push((value) => resolve({ ok: true, value }));
        }),
    };
    const { tableEvents } = mount(slow, false);
    await waitFor(() => expect(answers).toHaveLength(1));
    tableEvents.emit(CAMPAIGN, { kind: 'sessions' });
    await waitFor(() => expect(answers).toHaveLength(2));
    await act(async () => answers[1]?.([open(1)]));
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Sesión 1 en curso'));
    await act(async () => answers[0]?.([]));
    expect(screen.getByRole('status').textContent).toBe('Sesión 1 en curso');
  });

  test('keeps what it shows when a later look fails', async () => {
    const fake = createFakeSessions([open(1)]);
    const { tableEvents } = mount(fake, false);
    await screen.findByText('Sesión 1 en curso');
    fake.failure = 'network';
    tableEvents.emit(CAMPAIGN, { kind: 'sessions' });
    await waitFor(() => expect(count(fake, 'list')).toBe(2));
    await settle();
    expect(screen.getByRole('status').textContent).toBe('Sesión 1 en curso');
  });

  test('asks again every five seconds while the notices do not arrive, and not at four', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const fake = createFakeSessions();
    mount(fake, false);
    await settle();
    expect(count(fake, 'list')).toBe(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4999);
    });
    expect(count(fake, 'list')).toBe(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(count(fake, 'list')).toBe(2);
  });

  test('waits much longer while the notices are arriving', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const fake = createFakeSessions();
    const { tableEvents } = mount(fake, false);
    await settle();
    tableEvents.setLink(CAMPAIGN, 'live');
    await settle();
    const before = count(fake, 'list');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    expect(count(fake, 'list')).toBe(before);
  });
});

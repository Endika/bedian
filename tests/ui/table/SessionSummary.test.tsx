import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, test } from 'vitest';
import type { Services } from '../../../src/application/services';
import type { GameSession } from '../../../src/application/table/SessionGateway';
import { ServicesProvider } from '../../../src/ui/services/ServicesProvider';
import { SessionControl } from '../../../src/ui/table/SessionControl';
import { bareSession, createFakeSessions, type FakeSessions } from '../../fakes/fakeSessions';
import { createFakeTableEvents } from '../../fakes/fakeTableEvents';

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const session = (number: number, over: Partial<GameSession> = {}): GameSession =>
  bareSession({
    id: `s${number}`,
    number,
    startedAt: '2026-12-01T20:00:00Z',
    endedAt: '2026-12-01T22:00:00Z',
    ...over,
  });

function mount(fake: FakeSessions, isGm = true, tableEvents = createFakeTableEvents()) {
  render(
    <ServicesProvider services={{ sessions: fake, tableEvents } as unknown as Services}>
      <SessionControl campaignId={CAMPAIGN} isGm={isGm} />
    </ServicesProvider>,
  );
}

const settle = () => act(async () => {});
const button = (name: string) => screen.findByRole('button', { name });
const count = (fake: FakeSessions, call: string) =>
  fake.calls.filter((made) => made === call).length;

describe('closing a session', () => {
  async function close(fake: FakeSessions) {
    mount(fake);
    fireEvent.click(await button('Cerrar la sesión'));
    const dialog = await screen.findByRole('alertdialog');
    const confirm = Array.from(dialog.querySelectorAll('button')).find(
      (control) => control.textContent === 'Cerrar la sesión',
    ) as HTMLElement;
    fireEvent.click(confirm);
  }

  test('asks the server for its summaries, once, with the number of the session that closed', async () => {
    const fake = createFakeSessions([
      session(1, { summaryState: 'ready' }),
      bareSession({ id: 's2', number: 2, startedAt: 'x', endedAt: null }),
    ]);
    await close(fake);
    await waitFor(() => expect(count(fake, 'summarise 2 false')).toBe(1));
    await settle();
    expect(fake.calls.filter((call) => call.startsWith('summarise'))).toStrictEqual([
      'summarise 2 false',
    ]);
  });

  test('says it is writing them while it waits, and what they came to after', async () => {
    const fake = createFakeSessions([
      bareSession({ id: 's1', number: 1, startedAt: 'x', endedAt: null }),
    ]);
    const waiting: (() => void)[] = [];
    const original = fake.summarise.bind(fake);
    fake.summarise = async (...args) => {
      await new Promise<void>((resolve) => waiting.push(resolve));
      return original(...args);
    };
    await close(fake);
    expect(await screen.findByText('Escribiendo el resumen de la sesión 1…')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Escribirlo ahora' })).toBeNull();
    const held = fake.sessions[0] as GameSession;
    Object.assign(held, { summaryState: 'ready', summary: 'Lo que pasó.' });
    for (const resolve of waiting) resolve();
    expect(await screen.findByText('Resumen de la sesión 1.')).toBeTruthy();
  });

  test('does not ask when it could not close', async () => {
    const fake = createFakeSessions([
      bareSession({ id: 's1', number: 1, startedAt: 'x', endedAt: null }),
    ]);
    mount(fake);
    const closing = await button('Cerrar la sesión');
    fake.failure = 'forbidden';
    fireEvent.click(closing);
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(
      Array.from(dialog.querySelectorAll('button')).find(
        (c) => c.textContent === 'Cerrar la sesión',
      ) as HTMLElement,
    );
    await settle();
    expect(fake.calls.some((call) => call.startsWith('summarise'))).toBe(false);
  });

  test('does not ask when somebody else had closed it already', async () => {
    const fake = createFakeSessions([
      bareSession({ id: 's1', number: 1, startedAt: 'x', endedAt: null }),
    ]);
    fake.end = async () => {
      Object.assign(fake.sessions[0] as GameSession, { endedAt: 'y', summaryState: 'ready' });
      return { ok: true, value: { changed: false, session: null } };
    };
    await close(fake);
    expect(await screen.findByText('Resumen de la sesión 1.')).toBeTruthy();
    expect(fake.calls.some((call) => call.startsWith('summarise'))).toBe(false);
  });

  test('says in plain words if the server could not be asked, and the session stays closed', async () => {
    const fake = createFakeSessions([
      bareSession({ id: 's1', number: 1, startedAt: 'x', endedAt: null }),
    ]);
    fake.summarise = async () => ({ ok: false, error: 'unavailable' });
    await close(fake);
    await waitFor(() => expect(fake.sessions[0]?.endedAt).not.toBeNull());
    expect(await screen.findByText('El resumen de la sesión 1 aún no está escrito.')).toBeTruthy();
  });
});

describe('a summary that stays pending because the server died', () => {
  test('is never asked for again by an open page: not on opening it, not on the notices, not as time goes by', async () => {
    const fake = createFakeSessions([session(1, { summaryState: 'pending' })]);
    const tableEvents = createFakeTableEvents();
    mount(fake, true, tableEvents);
    expect(await screen.findByText('El resumen de la sesión 1 aún no está escrito.')).toBeTruthy();
    for (let notice = 0; notice < 3; notice += 1) {
      tableEvents.emit(CAMPAIGN, { kind: 'sessions' });
      await settle();
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(fake.calls.filter((call) => call.startsWith('summarise'))).toStrictEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Escribirlo ahora' }));
    await waitFor(() => expect(count(fake, 'summarise 1 false')).toBe(1));
  });

  test('is asked for once when the session closes, whatever the server answers, and then only by the button', async () => {
    const fake = createFakeSessions([
      bareSession({ id: 's1', number: 1, startedAt: 'x', endedAt: null }),
    ]);
    fake.summarise = async (...args) => {
      fake.calls.push(`summarise ${args[1]} ${args[2]}`);
      return { ok: false, error: 'network' };
    };
    const tableEvents = createFakeTableEvents();
    mount(fake, true, tableEvents);
    fireEvent.click(await button('Cerrar la sesión'));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(
      Array.from(dialog.querySelectorAll('button')).find(
        (control) => control.textContent === 'Cerrar la sesión',
      ) as HTMLElement,
    );
    await waitFor(() => expect(count(fake, 'summarise 1 false')).toBe(1));
    for (let notice = 0; notice < 3; notice += 1) {
      tableEvents.emit(CAMPAIGN, { kind: 'sessions' });
      await settle();
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(fake.calls.filter((call) => call.startsWith('summarise'))).toStrictEqual([
      'summarise 1 false',
    ]);
  });
});

describe('for a player', () => {
  test('there is nothing to see of the summaries', async () => {
    const fake = createFakeSessions([
      session(1, { summaryState: 'failed', summaryReason: 'timeout' }),
    ]);
    mount(fake, false);
    await waitFor(() => expect(count(fake, 'list')).toBe(1));
    await settle();
    expect(screen.queryByLabelText('Resumen de la sesión 1')).toBeNull();
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toStrictEqual(['Sesiones']);
    expect(document.body.textContent).not.toMatch(/No se ha podido|demasiado/);
  });
});

describe('the last session that closed', () => {
  test('is the only one shown', async () => {
    mount(
      createFakeSessions([
        session(1, { summaryState: 'failed' }),
        session(2, { summaryState: 'ready' }),
      ]),
    );
    expect(await screen.findByText('Resumen de la sesión 2.')).toBeTruthy();
    expect(screen.queryByText(/sesión 1/)).toBeNull();
  });

  test('has nothing to say when it was never to have summaries', async () => {
    const fake = createFakeSessions([session(1, { summaryState: 'none' })]);
    mount(fake);
    await button('Empezar una sesión');
    expect(screen.queryByRole('region', { name: 'Resumen de la sesión 1' })).toBeNull();
  });

  test('has nothing to say while no session has closed', async () => {
    const fake = createFakeSessions([
      bareSession({ id: 's1', number: 1, startedAt: 'x', endedAt: null }),
    ]);
    mount(fake);
    await button('Cerrar la sesión');
    expect(screen.queryByLabelText(/Resumen de la sesión/)).toBeNull();
  });
});

describe('a summary that is not written', () => {
  test('can be asked for now', async () => {
    const fake = createFakeSessions([session(1, { summaryState: 'pending' })]);
    mount(fake);
    fireEvent.click(await button('Escribirlo ahora'));
    await waitFor(() => expect(count(fake, 'summarise 1 false')).toBe(1));
  });

  test('says in plain words why the call could not be made', async () => {
    const fake = createFakeSessions([session(1, { summaryState: 'pending' })]);
    fake.failure = null;
    fake.summarise = async () => ({ ok: false, error: 'forbidden' });
    mount(fake);
    fireEvent.click(await button('Escribirlo ahora'));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Solo quien dirige la mesa puede hacer esto con las sesiones.',
    );
    fake.summarise = async () => ({ ok: true, value: 'ready' });
    fireEvent.click(screen.getByRole('button', { name: 'Escribirlo ahora' }));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });
});

describe('a summary that failed', () => {
  test('says why, and can be tried again, which asks again with a retry', async () => {
    const fake = createFakeSessions([
      session(1, { summaryState: 'failed', summaryReason: 'out_of_budget' }),
    ]);
    mount(fake);
    expect(
      await screen.findByText(
        'No se ha podido escribir el resumen de la sesión 1. Se ha gastado lo previsto para la IA.',
      ),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Intentarlo de nuevo' }));
    await waitFor(() => expect(count(fake, 'summarise 1 true')).toBe(1));
  });

  test('is not offered to be tried again when the session is too long, only to be written', async () => {
    mount(createFakeSessions([session(1, { summaryState: 'failed', summaryReason: 'too_long' })]));
    expect(await button('Escribirlo a mano')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Intentarlo de nuevo' })).toBeNull();
  });
});

describe('a session in which nothing was said', () => {
  test('says so and offers to write it', async () => {
    mount(createFakeSessions([session(1, { summaryState: 'empty' })]));
    expect(
      await screen.findByText('En la sesión 1 no se dijo nada, así que no hay nada que resumir.'),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Escribirlo a mano' })).toBeTruthy();
  });
});

describe('reading and correcting', () => {
  const ready = () => session(1, { summaryState: 'ready', summary: 'Para el grupo.' });
  const fieldOf = (name: string) => screen.findByLabelText(name) as Promise<HTMLTextAreaElement>;

  test('shows both texts, the one for the game master as it was read by name', async () => {
    const fake = createFakeSessions([ready()]);
    fake.gmSummaries.set(1, 'Para el máster.');
    mount(fake);
    fireEvent.click(await button('Leer y corregir'));
    expect((await fieldOf('Para el grupo')).value).toBe('Para el grupo.');
    expect((await fieldOf('Para el máster (solo lo lees tú)')).value).toBe('Para el máster.');
    expect(count(fake, 'gmSummary 1')).toBe(1);
    expect(screen.queryByRole('button', { name: 'Leer y corregir' })).toBeNull();
  });

  test('limits each text to what the table keeps', async () => {
    mount(createFakeSessions([ready()]));
    fireEvent.click(await button('Leer y corregir'));
    expect((await fieldOf('Para el grupo')).maxLength).toBe(8000);
    expect((await fieldOf('Para el máster (solo lo lees tú)')).maxLength).toBe(8000);
  });

  test('a summary not yet written starts with empty fields', async () => {
    mount(createFakeSessions([session(1, { summaryState: 'empty' })]));
    fireEvent.click(await button('Escribirlo a mano'));
    expect((await fieldOf('Para el grupo')).value).toBe('');
    expect((await fieldOf('Para el máster (solo lo lees tú)')).value).toBe('');
  });

  test('saves both texts as they are written, and then says it was written by hand', async () => {
    const fake = createFakeSessions([ready()]);
    mount(fake);
    fireEvent.click(await button('Leer y corregir'));
    fireEvent.input(await fieldOf('Para el grupo'), { target: { value: 'Corregido.' } });
    fireEvent.input(await fieldOf('Para el máster (solo lo lees tú)'), {
      target: { value: 'Secreto.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Resumen de la sesión 1, escrito a mano.')).toBeTruthy();
    expect(fake.sessions[0]).toMatchObject({ summary: 'Corregido.', summaryByHand: true });
    expect(fake.gmSummaries.get(1)).toBe('Secreto.');
    expect(screen.queryByLabelText('Para el grupo')).toBeNull();
  });

  test('does not carry the draft of a session over to the next one that closes', async () => {
    const fake = createFakeSessions([ready()]);
    const tableEvents = createFakeTableEvents();
    mount(fake, true, tableEvents);
    fireEvent.click(await button('Leer y corregir'));
    fireEvent.input(await fieldOf('Para el grupo'), { target: { value: 'Borrador de la 1.' } });
    fake.sessions.push(session(2, { summaryState: 'ready', summary: 'De la 2.' }));
    tableEvents.emit(CAMPAIGN, { kind: 'sessions' });
    expect(await screen.findByText('Resumen de la sesión 2.')).toBeTruthy();
    expect(screen.queryByLabelText('Para el grupo')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Leer y corregir' }));
    expect((await fieldOf('Para el grupo')).value).toBe('De la 2.');
    expect(fake.calls.some((call) => call.startsWith('editSummary'))).toBe(false);
  });

  test('saves only once on a double click', async () => {
    const fake = createFakeSessions([ready()]);
    mount(fake);
    fireEvent.click(await button('Leer y corregir'));
    fireEvent.input(await fieldOf('Para el grupo'), { target: { value: 'Otro.' } });
    const waiting: (() => void)[] = [];
    const original = fake.editSummary.bind(fake);
    fake.editSummary = async (...args) => {
      await new Promise<void>((resolve) => waiting.push(resolve));
      return original(...args);
    };
    const save = screen.getByRole('button', { name: 'Guardar' });
    fireEvent.click(save);
    fireEvent.click(save);
    await waitFor(() => expect(save.textContent).toBe('Guardando…'));
    for (const resolve of waiting) resolve();
    await screen.findByText('Resumen de la sesión 1, escrito a mano.');
    expect(waiting).toHaveLength(1);
  });

  test('says why it could not save, and keeps what was written', async () => {
    const fake = createFakeSessions([ready()]);
    mount(fake);
    fireEvent.click(await button('Leer y corregir'));
    fireEvent.input(await fieldOf('Para el grupo'), { target: { value: '   ' } });
    fireEvent.input(await fieldOf('Para el máster (solo lo lees tú)'), { target: { value: '' } });
    fake.editSummary = async () => ({ ok: false, error: 'invalid' });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Escribe algún texto, de 8000 caracteres como mucho.',
    );
    expect((await fieldOf('Para el grupo')).value).toBe('   ');
  });

  test('cancelling leaves things as they were and clears the message', async () => {
    const fake = createFakeSessions([ready()]);
    mount(fake);
    fireEvent.click(await button('Leer y corregir'));
    fake.editSummary = async () => ({ ok: false, error: 'invalid' });
    fireEvent.click(await button('Guardar'));
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByLabelText('Para el grupo')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('button', { name: 'Leer y corregir' })).toBeTruthy();
  });

  test('says why the summary of the game master could not be read, and opens nothing', async () => {
    const fake = createFakeSessions([ready()]);
    fake.gmSummary = async () => ({ ok: false, error: 'forbidden' });
    mount(fake);
    fireEvent.click(await button('Leer y corregir'));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Solo quien dirige la mesa puede hacer esto con las sesiones.',
    );
    expect(screen.queryByLabelText('Para el grupo')).toBeNull();
  });
});

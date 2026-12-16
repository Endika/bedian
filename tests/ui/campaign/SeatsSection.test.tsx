import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { CampaignSeats } from '../../../src/application/campaign/CampaignSeats';
import { inviteTokenFromHash } from '../../../src/application/campaign/invite';
import { castGroupId } from '../../../src/ui/campaign/SeatCast';
import { renderApp } from '../renderApp';
import { BEN, CAI, ME, seatsWorld, value } from '../seatsWorld';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'share');
  Reflect.deleteProperty(navigator, 'clipboard');
});

const open = (id: string) => `/bedian/campanas/${id}`;
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const plazas = () => screen.getByRole('heading', { level: 2, name: 'Plazas' });
const focusOn = (element: () => Element) =>
  waitFor(() => expect(document.activeElement).toBe(element()));
const seatItem = (position: number) =>
  screen.getByRole('heading', { level: 3, name: `Plaza ${position}` }).closest('li') as HTMLElement;

async function gmPage(controllers: readonly ('player' | 'ai')[] = ['player', 'ai']) {
  const world = await seatsWorld();
  const table = await world.table(ME, controllers);
  renderApp(open(table.id), world.props);
  await screen.findByRole('heading', { level: 2, name: 'Plazas' });
  await screen.findByRole('button', { name: 'Añadir plaza para una persona' });
  return { world, table };
}

describe('everybody reads the seats', () => {
  test('in order, with who sits and under which character, or that nobody does', async () => {
    const world = await seatsWorld();
    const { id, seats } = await world.table(BEN, ['player', 'ai', 'player', 'player']);
    await world.sit(BEN, seats[0] as string, ME);
    await world.sit(BEN, seats[2] as string, CAI);
    const aldara = await world.character(CAI, 'Aldara');
    value(await world.store.as(BEN).assignCharacter(seats[2] as string, aldara));
    renderApp(open(id), world.props);
    await screen.findByRole('heading', { level: 3, name: 'Plaza 1' });
    const items = screen.getAllByRole('listitem').filter((item) => item.querySelector('h3'));
    expect(items.map((item) => item.querySelector('h3')?.textContent)).toStrictEqual([
      'Plaza 1',
      'Plaza 2',
      'Plaza 3',
      'Plaza 4',
    ]);
    expect(within(seatItem(1)).getByText('Ana (tú)')).toBeTruthy();
    expect(within(seatItem(1)).getByText('Sin ficha')).toBeTruthy();
    expect(within(seatItem(2)).getByText('Compañero IA')).toBeTruthy();
    expect(within(seatItem(2)).getByText('Sin ficha')).toBeTruthy();
    expect(within(seatItem(3)).getByText('Cai')).toBeTruthy();
    expect(within(seatItem(3)).getByText('Aldara')).toBeTruthy();
    expect(within(seatItem(3)).getByText('Principal')).toBeTruthy();
    expect(within(seatItem(4)).getByText('Plaza libre')).toBeTruthy();
    expect(within(seatItem(4)).queryByText('Sin ficha')).toBeNull();
  });

  test('a table without seats says so', async () => {
    const world = await seatsWorld();
    const { id } = await world.table(ME, []);
    renderApp(open(id), world.props);
    expect(await screen.findByText('Esta mesa aún no tiene plazas.')).toBeTruthy();
  });

  test('says it is counting, and a failure is told with a retry', async () => {
    const world = await seatsWorld();
    const { id } = await world.table(ME, ['player']);
    let fail = true;
    const seats: CampaignSeats = {
      ...world.props.seats,
      list: (campaignId) =>
        fail
          ? Promise.resolve({ ok: false, error: 'network' })
          : world.props.seats.list(campaignId),
    };
    renderApp(open(id), world.withSeats(seats));
    expect(await screen.findByText('Contando las sillas…')).toBeTruthy();
    expect((await screen.findByText(/cuervos mensajeros/)).closest('[role=alert]')).toBeTruthy();
    fail = false;
    fireEvent.click(button('Reintentar'));
    expect(await screen.findByRole('heading', { level: 3, name: 'Plaza 1' })).toBeTruthy();
  });

  test('a list that throws is told as unknown', async () => {
    const world = await seatsWorld();
    const { id } = await world.table(ME, ['player']);
    const seats: CampaignSeats = {
      ...world.props.seats,
      list: () => Promise.reject(new Error('boom')),
    };
    renderApp(open(id), world.withSeats(seats));
    expect(await screen.findByText(/dragón se ha comido/)).toBeTruthy();
  });

  test('another member sees no controls', async () => {
    const world = await seatsWorld();
    const { id, seats } = await world.table(BEN, ['player', 'player', 'ai']);
    await world.sit(BEN, seats[0] as string, ME);
    await world.sit(BEN, seats[1] as string, CAI);
    renderApp(open(id), world.props);
    await screen.findByRole('heading', { level: 3, name: 'Plaza 2' });
    for (const position of [2, 3]) {
      expect(within(seatItem(position)).queryAllByRole('button')).toHaveLength(0);
      expect(within(seatItem(position)).queryByLabelText(/Añadir personaje/)).toBeNull();
    }
    expect(screen.queryByRole('button', { name: /Añadir plaza/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Invitar/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Quitar plaza/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Vaciar plaza/ })).toBeNull();
  });
});

describe('the gm adds and removes seats', () => {
  test('adds one for a person and one for the AI and says so', async () => {
    const { world, table } = await gmPage([]);
    expect(screen.getByText('Esta mesa aún no tiene plazas.')).toBeTruthy();
    fireEvent.click(button('Añadir plaza para una persona'));
    expect(await screen.findByRole('heading', { level: 3, name: 'Plaza 1' })).toBeTruthy();
    expect(screen.getByText('Plaza para una persona añadida.')).toBeTruthy();
    await focusOn(plazas);
    expect(screen.queryByText('Esta mesa aún no tiene plazas.')).toBeNull();
    fireEvent.click(button('Añadir plaza para la IA'));
    expect(await screen.findByRole('heading', { level: 3, name: 'Plaza 2' })).toBeTruthy();
    expect(screen.getByText('Plaza para la IA añadida.')).toBeTruthy();
    expect(world.store.rows(table.id).map((row) => row.controller)).toStrictEqual(['player', 'ai']);
  });

  test('at eight seats the buttons are off and the table says why', async () => {
    const { world, table } = await gmPage(Array(7).fill('player'));
    expect(screen.queryByText(/8 plazas es el máximo/)).toBeNull();
    fireEvent.click(button('Añadir plaza para una persona'));
    expect(await screen.findByRole('heading', { level: 3, name: 'Plaza 8' })).toBeTruthy();
    expect(await screen.findByText(/8 plazas es el máximo/)).toBeTruthy();
    for (const name of ['Añadir plaza para una persona', 'Añadir plaza para la IA']) {
      expect((button(name) as HTMLButtonElement).disabled).toBe(true);
    }
    expect(world.store.rows(table.id)).toHaveLength(8);
  });

  test('when the table fills up behind its back, the refusal is told', async () => {
    const { world, table } = await gmPage(['player']);
    for (let n = 0; n < 7; n++) value(await world.store.as(ME).addSeat(table.id, 'player'));
    fireEvent.click(button('Añadir plaza para la IA'));
    const alert = await screen.findByText(/caben 8 plazas/);
    await waitFor(() => expect(document.activeElement).toBe(alert));
    expect(alert.closest('[role=alert]')).toBeTruthy();
    expect(screen.queryByText('Plaza para la IA añadida.')).toBeNull();
  });

  test('removes a free seat or an AI seat without asking', async () => {
    const { world, table } = await gmPage(['player', 'ai']);
    fireEvent.click(within(seatItem(2)).getByRole('button', { name: 'Quitar plaza 2' }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Plaza 2' })).toBeNull());
    expect(screen.getByText('Plaza 2 quitada.')).toBeTruthy();
    await focusOn(plazas);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    fireEvent.click(within(seatItem(1)).getByRole('button', { name: 'Quitar plaza 1' }));
    await waitFor(() => expect(world.store.rows(table.id)).toHaveLength(0));
  });

  test('asks before removing an occupied seat, and cancelling changes nothing', async () => {
    const world = await seatsWorld();
    const { id, seats } = await world.table(ME, ['player']);
    await world.sit(ME, seats[0] as string, BEN);
    renderApp(open(id), world.props);
    await screen.findByRole('heading', { level: 3, name: 'Plaza 1' });
    fireEvent.click(button('Quitar plaza 1'));
    const dialog = screen.getByRole('alertdialog');
    expect(within(dialog).getByRole('heading', { name: '¿Quitar la plaza 1?' })).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(world.store.rows(id)).toHaveLength(1);
    fireEvent.click(button('Quitar plaza 1'));
    fireEvent.click(screen.getByRole('button', { name: 'Sí, quitar la plaza' }));
    await waitFor(() => expect(world.store.rows(id)).toHaveLength(0));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await focusOn(plazas);
    expect(world.campaigns.roleOf(id, BEN)).toBeUndefined();
  });

  test('empties an occupied seat after a confirmation', async () => {
    const world = await seatsWorld();
    const { id, seats } = await world.table(ME, ['player']);
    await world.sit(ME, seats[0] as string, BEN);
    renderApp(open(id), world.props);
    expect(await screen.findByText('Ben')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Invitar/ })).toBeNull();
    fireEvent.click(button('Vaciar plaza 1'));
    expect(
      within(screen.getByRole('alertdialog')).getByRole('heading', {
        name: '¿Vaciar la plaza 1?',
      }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sí, vaciar la plaza' }));
    expect(await screen.findByText('Plaza libre')).toBeTruthy();
    expect(screen.getByText('Plaza 1 vaciada.')).toBeTruthy();
    await focusOn(plazas);
    expect(world.campaigns.roleOf(id, BEN)).toBeUndefined();
    expect(screen.getByRole('button', { name: /Invitar/ })).toBeTruthy();
  });

  test('a refusal while confirming is told inside the question, which stays open', async () => {
    const world = await seatsWorld();
    const { id, seats } = await world.table(ME, ['player']);
    await world.sit(ME, seats[0] as string, BEN);
    const seatsApi: CampaignSeats = {
      ...world.props.seats,
      releaseSeat: () => Promise.resolve({ ok: false, error: 'network' }),
    };
    renderApp(open(id), world.withSeats(seatsApi));
    await screen.findByText('Ben');
    fireEvent.click(button('Vaciar plaza 1'));
    fireEvent.click(screen.getByRole('button', { name: 'Sí, vaciar la plaza' }));
    const dialog = screen.getByRole('alertdialog');
    expect(await within(dialog).findByText(/cuervos mensajeros/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByText(/cuervos mensajeros/)).toBeNull();
  });
});

describe('the gm invites', () => {
  function stubShare(share?: (data: ShareData) => Promise<void>) {
    if (share) Object.defineProperty(navigator, 'share', { configurable: true, value: share });
  }
  function stubClipboard(writeText: (text: string) => Promise<void>) {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  }

  async function invited() {
    const page = await gmPage(['player']);
    fireEvent.click(button('Invitar a la plaza 1'));
    const input = (await screen.findByLabelText('Enlace de invitación')) as HTMLInputElement;
    return { ...page, input };
  }

  test('shows the link in a read-only field, selected, with the note', async () => {
    const { input } = await invited();
    expect(input.readOnly).toBe(true);
    expect(input.value).toMatch(/^http:\/\/localhost(:\d+)?\/bedian\/unirse#[A-Za-z0-9_-]{43}$/);
    expect(inviteTokenFromHash(new URL(input.value).hash)).not.toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(input));
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe(input.value.length);
    expect(screen.getByText(/funciona una sola vez y caduca en 7 días/)).toBeTruthy();
    expect(screen.getByText('Enlace de invitación listo para la plaza 1.')).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Invitación para Plaza 1' })).toBeTruthy();
    await waitFor(() =>
      expect((button('Invitar a la plaza 1') as HTMLButtonElement).disabled).toBe(false),
    );
    expect(document.activeElement).toBe(input);
  });

  test('the link seats whoever follows it, once', async () => {
    const { world, table, input } = await invited();
    const token = new URL(input.value).hash.slice(1);
    expect(value(await world.store.as(BEN).acceptInvite(token))).toBe(table.id);
    expect(await world.store.as(CAI).acceptInvite(token)).toStrictEqual({
      ok: false,
      error: 'invalid_invitation',
    });
  });

  test('inviting again gives a new link and cancels the old one', async () => {
    const { world, input } = await invited();
    const first = input.value;
    fireEvent.click(button('Invitar a la plaza 1'));
    await waitFor(() =>
      expect((screen.getByLabelText('Enlace de invitación') as HTMLInputElement).value).not.toBe(
        first,
      ),
    );
    expect(await world.store.as(BEN).acceptInvite(new URL(first).hash.slice(1))).toStrictEqual({
      ok: false,
      error: 'invalid_invitation',
    });
  });

  test('copies the link', async () => {
    const written: string[] = [];
    stubClipboard(async (text) => {
      written.push(text);
    });
    const { input } = await invited();
    fireEvent.click(button('Copiar enlace'));
    expect(await screen.findByText('Enlace copiado.')).toBeTruthy();
    expect(written).toStrictEqual([input.value]);
  });

  test('when copying is refused, the link is selected and the person is told', async () => {
    stubClipboard(() => Promise.reject(new Error('denied')));
    const { input } = await invited();
    input.setSelectionRange(0, 0);
    fireEvent.click(button('Copiar enlace'));
    expect(await screen.findByText(/está seleccionado, cópialo con Ctrl\+C/)).toBeTruthy();
    expect(document.activeElement).toBe(input);
    expect(input.selectionEnd).toBe(input.value.length);
  });

  test('without a clipboard it falls back the same way', async () => {
    const { input } = await invited();
    fireEvent.click(button('Copiar enlace'));
    expect(await screen.findByText(/está seleccionado/)).toBeTruthy();
    expect(document.activeElement).toBe(input);
  });

  test('focusing the field selects the link', async () => {
    const { input } = await invited();
    input.setSelectionRange(2, 2);
    fireEvent.focus(input);
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe(input.value.length);
  });

  test('offers sharing only where the browser can, and shares the link', async () => {
    const shared: ShareData[] = [];
    stubShare(async (data) => {
      shared.push(data);
    });
    const { input } = await invited();
    fireEvent.click(button('Compartir…'));
    await waitFor(() => expect(shared).toHaveLength(1));
    expect(shared[0]).toStrictEqual({ title: 'Invitación a La mina', url: input.value });
  });

  test('without Web Share there is no share button', async () => {
    await invited();
    expect(screen.queryByRole('button', { name: 'Compartir…' })).toBeNull();
  });

  test('closing the share sheet says nothing, any other failure sends the person to copy', async () => {
    stubShare(() => Promise.reject(new DOMException('closed', 'AbortError')));
    await invited();
    fireEvent.click(button('Compartir…'));
    await waitFor(() => expect(document.activeElement).not.toBeNull());
    expect(screen.queryByText(/No se ha podido compartir/)).toBeNull();
    cleanup();
    stubShare(() => Promise.reject(new Error('nope')));
    await invited();
    fireEvent.click(button('Compartir…'));
    expect(await screen.findByText(/No se ha podido compartir/)).toBeTruthy();
  });

  test('sends by email through a mailto link that opens the own mail program', async () => {
    const { input } = await invited();
    const link = screen.getByRole('link', { name: 'Enviar por email' });
    const href = link.getAttribute('href') as string;
    expect(href.startsWith('mailto:?subject=')).toBe(true);
    const query = new URLSearchParams(href.slice('mailto:?'.length));
    expect(query.get('subject')).toBe('Te invito a jugar a La mina en Bedian');
    expect(query.get('body')).toContain(input.value);
  });

  test('a refusal is told and no link shows', async () => {
    const world = await seatsWorld();
    const { id } = await world.table(ME, ['player']);
    const seats: CampaignSeats = {
      ...world.props.seats,
      createInvite: () => Promise.resolve({ ok: false, error: 'invalid' }),
    };
    renderApp(open(id), world.withSeats(seats));
    await screen.findByRole('heading', { level: 3, name: 'Plaza 1' });
    fireEvent.click(button('Invitar a la plaza 1'));
    const alert = await screen.findByText(/ya no está como la recordabas/);
    await waitFor(() => expect(document.activeElement).toBe(alert));
    expect(screen.queryByLabelText('Enlace de invitación')).toBeNull();
  });

  test('the link goes away when the seat is taken', async () => {
    const { world, table, input } = await invited();
    await world.store.as(BEN).acceptInvite(new URL(input.value).hash.slice(1));
    fireEvent.click(button('Añadir plaza para la IA'));
    await screen.findByRole('heading', { level: 3, name: 'Plaza 2' });
    expect(screen.queryByLabelText('Enlace de invitación')).toBeNull();
    expect(world.store.rows(table.id)[0]?.userId).toBe(BEN);
  });
});

describe('the gm sits at their own table', () => {
  const sitButton = (position: number) =>
    within(seatItem(position)).queryByRole('button', {
      name: `Sentarme aquí en la plaza ${position}`,
    });

  test('offers it on free person seats only, next to inviting, and sits there', async () => {
    const { world, table } = await gmPage(['player', 'ai', 'player']);
    await world.character(ME, 'Robo');
    expect(within(seatItem(2)).queryByRole('button', { name: /Sentarme aquí/ })).toBeNull();
    fireEvent.click(sitButton(1) as HTMLElement);
    expect(await screen.findByText('Te has sentado en la plaza 1.')).toBeTruthy();
    await focusOn(plazas);
    expect(world.store.rows(table.id)[0]?.userId).toBe(ME);
    expect(within(seatItem(1)).getByText('Ana (tú)')).toBeTruthy();
    expect(within(seatItem(1)).queryByRole('button', { name: /Invitar/ })).toBeNull();
    const box = await within(seatItem(1)).findByRole('combobox', {
      name: 'Añadir personaje a la plaza 1',
    });
    fireEvent.focus(box);
    expect(
      within(seatItem(1))
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toStrictEqual(['Robo']);
  });

  test('is hidden on every seat once the gm holds one', async () => {
    const world = await seatsWorld();
    const { id, seats } = await world.table(ME, ['player', 'player']);
    value(await world.store.as(ME).takeSeat(seats[0] as string));
    renderApp(open(id), world.props);
    await screen.findByRole('heading', { level: 3, name: 'Plaza 2' });
    expect(within(seatItem(2)).getByRole('button', { name: /Invitar/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Sentarme aquí/ })).toBeNull();
  });

  test('is not offered to a player', async () => {
    const world = await seatsWorld();
    const { id, seats } = await world.table(BEN, ['player', 'player']);
    await world.sit(BEN, seats[0] as string, ME);
    renderApp(open(id), world.props);
    await screen.findByRole('heading', { level: 3, name: 'Plaza 2' });
    expect(screen.queryByRole('button', { name: /Sentarme aquí/ })).toBeNull();
  });

  test('a refusal is told and the seat stays free', async () => {
    const { world, table } = await gmPage(['player']);
    const seats: CampaignSeats = {
      ...world.props.seats,
      takeSeat: () => Promise.resolve({ ok: false, error: 'invalid' }),
    };
    cleanup();
    renderApp(open(table.id), world.withSeats(seats));
    fireEvent.click(await screen.findByRole('button', { name: /Sentarme aquí/ }));
    expect(await screen.findByText(/otra persona la ha movido/)).toBeTruthy();
    expect(world.store.rows(table.id)[0]?.userId).toBeNull();
  });

  test('has no emptying, and removing the seat says the gm keeps running the table', async () => {
    const world = await seatsWorld();
    const { id, seats } = await world.table(ME, ['player']);
    value(await world.store.as(ME).takeSeat(seats[0] as string));
    renderApp(open(id), world.props);
    await screen.findByRole('button', { name: 'Dejar la plaza' });
    expect(screen.queryByRole('button', { name: /Vaciar plaza/ })).toBeNull();
    fireEvent.click(button(/Quitar plaza/));
    const dialog = screen.getByRole('alertdialog');
    expect(within(dialog).getByText(/Seguirás dirigiendo la mesa/)).toBeTruthy();
    expect(within(dialog).queryByText(/pierde el acceso/)).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Sí, quitar la plaza' }));
    expect(await screen.findByText('Plaza 1 quitada.')).toBeTruthy();
    expect(world.campaigns.roleOf(id, ME)).toBe('gm');
    expect(world.store.rows(id)).toStrictEqual([]);
  });

  test('leaves after a confirmation, stays on the table as its gm and can sit again', async () => {
    const world = await seatsWorld();
    const { id, seats } = await world.table(ME, ['player']);
    value(await world.store.as(ME).takeSeat(seats[0] as string));
    renderApp(open(id), world.props);
    fireEvent.click(await screen.findByRole('button', { name: 'Dejar la plaza' }));
    const dialog = screen.getByRole('alertdialog');
    expect(within(dialog).getByText(/Seguirás dirigiendo la mesa/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Sí, dejar la plaza' }));
    expect(
      await screen.findByText('Te has levantado de la plaza. Sigues dirigiendo la mesa.'),
    ).toBeTruthy();
    expect(location.pathname).toBe(open(id));
    expect(world.campaigns.roleOf(id, ME)).toBe('gm');
    expect(world.store.rows(id)[0]?.userId).toBeNull();
    expect(await screen.findByRole('button', { name: /Sentarme aquí/ })).toBeTruthy();
  });
});

describe('the person in a seat leaves', () => {
  async function seated() {
    const world = await seatsWorld();
    const { id, seats } = await world.table(BEN, ['player', 'player']);
    await world.sit(BEN, seats[0] as string, ME);
    return { world, id, seat: seats[0] as string };
  }

  test('leaves after a confirmation, loses the table and lands on the list with a message', async () => {
    const { world, id } = await seated();
    renderApp(open(id), world.props);
    fireEvent.click(await screen.findByRole('button', { name: 'Dejar la plaza' }));
    const dialog = screen.getByRole('alertdialog');
    expect(within(dialog).getByRole('heading', { name: '¿Dejar la plaza?' })).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(world.campaigns.roleOf(id, ME)).toBe('player');
    fireEvent.click(screen.getByRole('button', { name: 'Dejar la plaza' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sí, dejar la plaza' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Tus partidas' })).toBeTruthy();
    expect(location.pathname).toBe('/bedian/campanas');
    expect(await screen.findByText(/Has dejado la plaza/)).toBeTruthy();
    expect(world.campaigns.roleOf(id, ME)).toBeUndefined();
    expect(screen.queryByRole('link', { name: 'La mina' })).toBeNull();
  });

  test('the message is said once', async () => {
    const { world, id } = await seated();
    renderApp(open(id), world.props);
    fireEvent.click(await screen.findByRole('button', { name: 'Dejar la plaza' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sí, dejar la plaza' }));
    await screen.findByRole('heading', { level: 1, name: 'Tus partidas' });
    expect(await screen.findByText(/Has dejado la plaza/)).toBeTruthy();
    cleanup();
    renderApp('/bedian/campanas', world.props);
    await screen.findByRole('heading', { level: 1, name: 'Tus partidas' });
    expect(screen.queryByText(/Has dejado la plaza/)).toBeNull();
  });

  test('a refusal on leaving keeps the person at the table', async () => {
    const { world, id } = await seated();
    const seats: CampaignSeats = {
      ...world.props.seats,
      leaveSeat: () => Promise.resolve({ ok: false, error: 'unknown' }),
    };
    renderApp(open(id), world.withSeats(seats));
    fireEvent.click(await screen.findByRole('button', { name: 'Dejar la plaza' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sí, dejar la plaza' }));
    const dialog = screen.getByRole('alertdialog');
    expect(await within(dialog).findByText(/dragón se ha comido/)).toBeTruthy();
    expect(location.pathname).toBe(open(id));
  });
});

describe('the gm casts the seats', () => {
  async function cast() {
    const world = await seatsWorld();
    const { id, seats } = await world.table(ME, ['player', 'ai', 'player']);
    await world.sit(ME, seats[0] as string, BEN);
    const aldara = await world.character(BEN, 'Aldara');
    const boro = await world.character(BEN, 'Boro');
    await world.character(BEN, 'Foránea', 'other-rules');
    await world.character(CAI, 'De Cai');
    const robo = await world.character(ME, 'Robo');
    renderApp(open(id), world.props);
    await waitFor(() => adder(1));
    return { world, id, seats: seats as string[], aldara, boro, robo };
  }

  const adder = (position: number) =>
    within(seatItem(position)).getByRole('combobox', {
      name: `Añadir personaje a la plaza ${position}`,
    }) as HTMLInputElement;
  const optionNames = (position: number) => {
    fireEvent.focus(adder(position));
    return within(seatItem(position))
      .queryAllByRole('option')
      .map((option) => option.textContent);
  };
  const choose = async (position: number, name: string) => {
    await waitFor(() => {
      fireEvent.focus(adder(position));
      expect(within(seatItem(position)).getByRole('option', { name })).toBeTruthy();
    });
    fireEvent.click(within(seatItem(position)).getByRole('option', { name }));
  };

  test('offers the sheets of the person of the ruleset, and none else, and adds one', async () => {
    const { world, id, aldara } = await cast();
    expect(optionNames(1)).toStrictEqual(['Aldara', 'Boro']);
    const add = within(seatItem(1)).getByRole('button', { name: 'Añadir a la plaza 1' });
    expect((add as HTMLButtonElement).disabled).toBe(true);
    await choose(1, 'Aldara');
    expect((add as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(add);
    expect(await screen.findByText('Personaje asignado a la plaza 1.')).toBeTruthy();
    await focusOn(() =>
      within(seatItem(1)).getByRole('group', { name: 'Personajes de la plaza 1' }),
    );
    await waitFor(() => expect(optionNames(1)).toStrictEqual(['Boro']));
    expect(adder(1).value).toBe('');
    expect((add as HTMLButtonElement).disabled).toBe(true);
    expect(world.store.rows(id)[0]?.cast).toStrictEqual([{ characterId: aldara, principal: true }]);
    expect(within(seatItem(1)).getByText('Principal')).toBeTruthy();
    expect(within(seatItem(1)).queryByText('Sin ficha')).toBeNull();
  });

  test('casts several, makes another the principal and takes one out', async () => {
    const { world, id, aldara, boro } = await cast();
    for (const [sheet, name] of [
      [aldara, 'Aldara'],
      [boro, 'Boro'],
    ] as const) {
      await choose(1, name);
      fireEvent.click(within(seatItem(1)).getByRole('button', { name: 'Añadir a la plaza 1' }));
      await waitFor(() => expect(world.store.rows(id)[0]?.cast.at(-1)?.characterId).toBe(sheet));
    }
    await screen.findByText('Boro');
    expect(
      within(seatItem(1)).queryByRole('button', { name: 'Hacer principal a Aldara' }),
    ).toBeNull();
    fireEvent.click(within(seatItem(1)).getByRole('button', { name: 'Hacer principal a Boro' }));
    expect(
      await screen.findByText('Boro es ahora el personaje principal de la plaza 1.'),
    ).toBeTruthy();
    await waitFor(() =>
      expect(world.store.rows(id)[0]?.cast.map((one) => one.principal)).toStrictEqual([
        false,
        true,
      ]),
    );
    const names = within(seatItem(1))
      .getAllByRole('listitem')
      .map((item) => item.textContent);
    expect(names[0]).toContain('Boro');
    expect(names[0]).toContain('Principal');
    fireEvent.click(within(seatItem(1)).getByRole('button', { name: 'Quitar a Boro de la plaza' }));
    expect(await screen.findByText('Boro ya no juega en la plaza 1.')).toBeTruthy();
    await waitFor(() =>
      expect(world.store.rows(id)[0]?.cast).toStrictEqual([
        { characterId: aldara, principal: true },
      ]),
    );
  });

  test('an AI seat is cast with the sheets of the gm', async () => {
    const { world, id } = await cast();
    expect(optionNames(2)).toStrictEqual(['Robo']);
    await choose(2, 'Robo');
    fireEvent.click(within(seatItem(2)).getByRole('button', { name: 'Añadir a la plaza 2' }));
    await waitFor(() => expect(world.store.rows(id)[1]?.cast).toHaveLength(1));
    expect(await within(seatItem(2)).findByText('Principal')).toBeTruthy();
  });

  test('a free seat has nobody to cast', async () => {
    await cast();
    const free = seatItem(3);
    expect(within(free).queryByRole('group')).toBeNull();
    expect(within(free).queryByLabelText(/Añadir personaje/)).toBeNull();
  });

  test('says when no sheet is left to cast', async () => {
    const world = await seatsWorld();
    const { id, seats } = await world.table(ME, ['player']);
    await world.sit(ME, seats[0] as string, BEN);
    const only = await world.character(BEN, 'Aldara');
    value(await world.store.as(ME).assignCharacter(seats[0] as string, only));
    renderApp(open(id), world.props);
    expect(await screen.findByText(/No quedan fichas por asignar/)).toBeTruthy();
    expect(screen.queryByLabelText(/Añadir personaje/)).toBeNull();
  });

  test('a refusal is told and nothing changes', async () => {
    const { world, id } = await cast();
    cleanup();
    const refusing: CampaignSeats = {
      ...world.props.seats,
      assignCharacter: () => Promise.resolve({ ok: false, error: 'forbidden' }),
    };
    renderApp(open(id), world.withSeats(refusing));
    await waitFor(() => adder(1));
    await choose(1, 'Aldara');
    fireEvent.click(within(seatItem(1)).getByRole('button', { name: 'Añadir a la plaza 1' }));
    expect(await screen.findByText(/Esa jugada no te toca/)).toBeTruthy();
    expect(world.store.rows(id)[0]?.cast).toStrictEqual([]);
  });

  test('a list of candidates that fails is told, with a retry; one that throws is unknown', async () => {
    const world = await seatsWorld();
    const { id } = await world.table(ME, ['player']);
    let fail = true;
    const failing: CampaignSeats = {
      ...world.props.seats,
      listCastable: (campaignId) =>
        fail
          ? Promise.resolve({ ok: false, error: 'network' })
          : world.props.seats.listCastable(campaignId),
    };
    renderApp(open(id), world.withSeats(failing));
    expect(await screen.findByText(/cuervos mensajeros/)).toBeTruthy();
    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(screen.queryByText(/cuervos mensajeros/)).toBeNull());
    cleanup();
    const throwing: CampaignSeats = {
      ...world.props.seats,
      listCastable: () => Promise.reject(new Error('boom')),
    };
    renderApp(open(id), world.withSeats(throwing));
    expect(await screen.findByText(/dragón se ha comido/)).toBeTruthy();
  });

  test('the person in the seat and the others only read who plays what', async () => {
    const world = await seatsWorld();
    const { id, seats } = await world.table(BEN, ['player', 'player']);
    await world.sit(BEN, seats[0] as string, ME);
    await world.sit(BEN, seats[1] as string, CAI);
    const aldara = await world.character(ME, 'Aldara');
    const mula = await world.character(ME, 'Mula');
    value(await world.store.as(BEN).assignCharacter(seats[0] as string, aldara));
    value(await world.store.as(BEN).assignCharacter(seats[0] as string, mula));
    const listed = vi.spyOn(world.props.seats, 'listCastable');
    renderApp(open(id), world.props);
    await screen.findByText('Mula');
    const mine = within(seatItem(1));
    expect(mine.getByRole('group', { name: 'Personajes de la plaza 1' })).toBeTruthy();
    expect(mine.getAllByRole('listitem').map((item) => item.textContent)).toStrictEqual([
      'AldaraPrincipal',
      'Mula',
    ]);
    expect(mine.queryByRole('button', { name: /principal|Quitar a|Añadir/ })).toBeNull();
    expect(within(seatItem(2)).getByText('Sin ficha')).toBeTruthy();
    expect(screen.queryByLabelText(/Añadir personaje/)).toBeNull();
    expect(listed).not.toHaveBeenCalled();
  });
});

beforeEach(() => {
  cleanup();
});

describe('an answer that comes after the table changed', () => {
  test.each([
    ['arrives', (resolve: (value: never) => void) => resolve({ ok: true, value: [] } as never)],
    ['fails', (_: unknown, reject: (reason: Error) => void) => reject(new Error('late'))],
  ])('is ignored when it %s', async (_name, settle) => {
    const world = await seatsWorld();
    const first = await world.table(ME, ['player'], 'Primera');
    const second = await world.table(ME, ['ai', 'ai'], 'Segunda');
    const pending: (() => void)[] = [];
    const seats: CampaignSeats = {
      ...world.props.seats,
      list: (campaignId) =>
        campaignId === first.id
          ? new Promise((resolve, reject) => {
              pending.push(() => settle(resolve as never, reject));
            })
          : world.props.seats.list(campaignId),
    };
    renderApp(open(first.id), world.withSeats(seats));
    await waitFor(() => expect(pending.length).toBeGreaterThan(0));
    window.history.pushState({}, '', open(second.id));
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(await screen.findByRole('heading', { level: 3, name: 'Plaza 2' })).toBeTruthy();
    for (const finish of pending) finish();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.getAllByText('Compañero IA')).toHaveLength(2);
    expect(screen.queryByText('Plaza libre')).toBeNull();
  });
});

describe('a list of candidates that comes after the table changed', () => {
  test.each([
    ['arrives', (resolve: (value: never) => void) => resolve({ ok: true, value: [] } as never)],
    ['fails', (_: unknown, reject: (reason: Error) => void) => reject(new Error('late'))],
  ])('is ignored when it %s', async (_name, settle) => {
    const world = await seatsWorld();
    const first = await world.table(ME, ['ai'], 'Primera');
    const second = await world.table(ME, ['ai', 'ai'], 'Segunda');
    const pending: (() => void)[] = [];
    const seats: CampaignSeats = {
      ...world.props.seats,
      listCastable: (campaignId) =>
        campaignId === first.id
          ? new Promise((resolve, reject) => {
              pending.push(() => settle(resolve as never, reject));
            })
          : world.props.seats.listCastable(campaignId),
    };
    renderApp(open(first.id), world.withSeats(seats));
    await waitFor(() => expect(pending.length).toBeGreaterThan(0));
    window.history.pushState({}, '', open(second.id));
    window.dispatchEvent(new PopStateEvent('popstate'));
    await screen.findByRole('heading', { level: 3, name: 'Plaza 2' });
    for (const finish of pending) finish();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.queryByText(/dragón se ha comido/)).toBeNull();
  });
});

describe('the person in a seat picks their character', () => {
  async function playerPage() {
    const world = await seatsWorld();
    const { id, seats } = await world.table(BEN, ['player', 'player']);
    await world.sit(BEN, seats[0] as string, ME);
    await world.sit(BEN, seats[1] as string, CAI);
    return { world, id, seats, open: () => renderApp(open(id), world.props) };
  }

  test('offers their own sheets of the ruleset that no seat plays, and casts the one chosen', async () => {
    const page = await playerPage();
    const aldara = await page.world.character(ME, 'Aldara');
    await page.world.character(ME, 'Foránea', 'other-rules');
    const taken = await page.world.character(ME, 'Ocupada');
    await page.world.character(CAI, 'De Cai');
    value(
      await page.world.store
        .as(BEN)
        .assignCharacter(page.seats[1] as string, await page.world.character(CAI, 'Cira')),
    );
    value(await page.world.store.as(BEN).assignCharacter(page.seats[0] as string, taken));
    value(await page.world.store.as(BEN).unassignCharacter(page.seats[0] as string, taken));
    page.open();
    const picker = await screen.findByRole('group', { name: 'Elige tu personaje' });
    expect(
      within(picker)
        .getAllByRole('radio')
        .map((radio) => radio.id)
        .sort(),
    ).toStrictEqual([`pick-${aldara}`, `pick-${taken}`].sort());
    expect(within(picker).queryByRole('button')).toBeNull();
    fireEvent.click(within(picker).getByRole('radio', { name: /Aldara/ }));
    fireEvent.click(within(picker).getByRole('button', { name: 'Elegir a Aldara' }));
    expect(await screen.findByText('Aldara ya juega en tu plaza.')).toBeTruthy();
    await waitFor(() =>
      expect(screen.queryByRole('group', { name: 'Elige tu personaje' })).toBeNull(),
    );
    expect(within(seatItem(1)).getByText('Principal')).toBeTruthy();
    const mine = value(await page.world.store.as(BEN).list(page.id))[0];
    expect(mine?.characters.map(({ id }) => id)).toStrictEqual([aldara]);
    await focusOn(() => document.getElementById(castGroupId(page.seats[0] as string)) as Element);
  });

  test('a character just made arrives chosen', async () => {
    const page = await playerPage();
    const fresh = await page.world.character(ME, 'Nueva');
    await page.world.character(ME, 'Aldara');
    renderApp(`${open(page.id)}?personaje=${fresh}`, page.world.props);
    const picker = await screen.findByRole('group', { name: 'Elige tu personaje' });
    expect((within(picker).getByRole('radio', { name: /Nueva/ }) as HTMLInputElement).checked).toBe(
      true,
    );
    expect(within(picker).getByRole('button', { name: 'Elegir a Nueva' })).toBeTruthy();
  });

  test('without sheets it says so and sends them to create one from this table', async () => {
    const page = await playerPage();
    page.open();
    const picker = await screen.findByRole('group', { name: 'Elige tu personaje' });
    expect(within(picker).getByText(/No tienes ninguna ficha disponible/)).toBeTruthy();
    expect(within(picker).getByRole('link', { name: 'Crear uno nuevo' }).getAttribute('href')).toBe(
      `/bedian/personajes/nuevo?campana=${page.id}`,
    );
  });

  test('the gm and the other seats see no picker, nor a button to change', async () => {
    const page = await playerPage();
    await page.world.character(ME, 'Aldara');
    page.open();
    await screen.findByRole('group', { name: 'Elige tu personaje' });
    expect(within(seatItem(2)).queryByRole('group', { name: 'Elige tu personaje' })).toBeNull();
    expect(within(seatItem(2)).queryByRole('button', { name: 'Cambiar de personaje' })).toBeNull();
    cleanup();
    const gm = await gmPage(['player']);
    await gm.world.character(ME, 'Mía');
    expect(screen.queryByRole('group', { name: 'Elige tu personaje' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cambiar de personaje' })).toBeNull();
  });

  test('with a character playing, the person changes it whenever they like, or leaves it', async () => {
    const page = await playerPage();
    const first = await page.world.character(ME, 'Aldara');
    await page.world.character(ME, 'Borja');
    value(await page.world.store.as(BEN).assignCharacter(page.seats[0] as string, first));
    page.open();
    const change = await screen.findByRole('button', { name: 'Cambiar de personaje' });
    expect(screen.queryByRole('group', { name: /^Cambiar de personaje/ })).toBeNull();
    fireEvent.click(change);
    const picker = await screen.findByRole('group', { name: 'Cambiar de personaje' });
    expect(screen.queryByRole('button', { name: 'Cambiar de personaje' })).toBeNull();
    const current = within(picker).getByRole('radio', {
      name: /Aldara \(actual\)/,
    }) as HTMLInputElement;
    expect(current.checked).toBe(true);
    expect(current.name).toBe(`pick-${page.id}`);
    const names = [...picker.querySelectorAll('.pick-name')].map((name) => name.textContent);
    expect(names).toEqual(['Borja', 'Aldara (actual)']);
    expect(within(picker).queryByRole('button', { name: /^Elegir/ })).toBeNull();
    fireEvent.click(within(picker).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('group', { name: 'Cambiar de personaje' })).toBeNull();
    fireEvent.click(button('Cambiar de personaje'));
    fireEvent.click(await screen.findByRole('radio', { name: /Borja/ }));
    fireEvent.click(button('Elegir a Borja'));
    expect(await screen.findByText('Borja ya juega en tu plaza.')).toBeTruthy();
    await waitFor(() =>
      expect(screen.queryByRole('group', { name: 'Cambiar de personaje' })).toBeNull(),
    );
    const mine = value(await page.world.store.as(BEN).list(page.id))[0];
    expect(mine?.characters.map(({ name }) => name)).toStrictEqual(['Borja']);
    expect(within(seatItem(1)).getByText('Borja')).toBeTruthy();
    expect(within(seatItem(1)).getByRole('button', { name: 'Cambiar de personaje' })).toBeTruthy();
  });

  test('an address that is not a character id suggests nothing', async () => {
    const page = await playerPage();
    await page.world.character(ME, 'Aldara');
    renderApp(`${open(page.id)}?personaje=../x`, page.world.props);
    const picker = await screen.findByRole('group', { name: 'Elige tu personaje' });
    expect(within(picker).queryByRole('button', { name: /^Elegir/ })).toBeNull();
  });

  test('says when the sheets cannot be read, and tries again', async () => {
    const page = await playerPage();
    const listing = page.world.characters.as(ME);
    let fail = true;
    const characters = {
      ...listing,
      list: async () => (fail ? ({ ok: false, error: 'network' } as const) : listing.list()),
    };
    renderApp(open(page.id), { ...page.world.props, characters });
    expect(await screen.findByText(/No he podido abrir tus personajes/)).toBeTruthy();
    fail = false;
    fireEvent.click(button('Reintentar'));
    expect(await screen.findByRole('group', { name: 'Elige tu personaje' })).toBeTruthy();
  });

  test('says why when the table refuses the pick', async () => {
    const page = await playerPage();
    await page.world.character(ME, 'Aldara');
    const failing = {
      ...page.world.store.as(ME),
      pickCharacter: async () => ({ ok: false, error: 'invalid' }) as const,
    };
    renderApp(open(page.id), page.world.withSeats(failing));
    const listed = () => page.world.store.calls.filter((call) => call === `list:${ME}`).length;
    fireEvent.click(await screen.findByRole('radio', { name: /Aldara/ }));
    const before = listed();
    fireEvent.click(button('Elegir a Aldara'));
    expect(await screen.findByText(/La plaza ya no está como la recordabas/)).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Elige tu personaje' })).toBeTruthy();
    await waitFor(() => expect(listed()).toBe(before + 1));
  });

  test('the gm sees the choice and can still change it', async () => {
    const world = await seatsWorld();
    const table = await world.table(ME, ['player']);
    await world.sit(ME, table.seats[0] as string, BEN);
    const bens = await world.character(BEN, 'Bran');
    await world.character(BEN, 'Mula');
    value(await world.store.as(BEN).pickCharacter(table.seats[0] as string, bens));
    renderApp(open(table.id), world.props);
    expect(
      await within(
        await screen.findByRole('heading', { level: 3, name: 'Plaza 1' }).then(() => seatItem(1)),
      ).findByText('Bran'),
    ).toBeTruthy();
    const box = await within(seatItem(1)).findByRole('combobox', {
      name: 'Añadir personaje a la plaza 1',
    });
    await waitFor(() => {
      fireEvent.focus(box);
      expect(within(seatItem(1)).getByRole('option', { name: 'Mula' })).toBeTruthy();
    });
    fireEvent.click(within(seatItem(1)).getByRole('option', { name: 'Mula' }));
    fireEvent.click(within(seatItem(1)).getByRole('button', { name: 'Añadir a la plaza 1' }));
    expect(await within(seatItem(1)).findByText('Mula')).toBeTruthy();
  });
});

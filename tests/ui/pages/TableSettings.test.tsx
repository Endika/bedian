import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, describe, expect, test } from 'vitest';
import { UNCONFIGURED_MESSAGE } from '../../../src/application/auth/messages';
import type { CampaignAccess } from '../../../src/application/campaign/CampaignAccess';
import { DEFAULT_BAR_COLORS } from '../../../src/domain/campaign/barColors';
import { createFakeAuth } from '../../fakes/fakeAuth';
import { createFakeCampaignStore } from '../../fakes/fakeCampaigns';
import { renderApp } from '../renderApp';

afterEach(cleanup);

const USER = 'user-ana@example.com';
const PATH = '/bedian/mesa/ajustes';

async function seat() {
  const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
  await auth.signIn('ana@example.com', 'secret123');
  const campaignStore = createFakeCampaignStore();
  const campaigns = campaignStore.as(USER);
  const sandbox = await campaigns.ensureSandbox('srd-5.2');
  if (!sandbox.ok) throw new Error('no sandbox');
  return { auth, campaigns, campaignStore, id: sandbox.value.id };
}

const stored = async (campaigns: CampaignAccess, id: string) => {
  const result = await campaigns.getSettings(id);
  if (!result.ok) throw new Error('no settings');
  return result.value;
};

const radio = (name: string, group?: string) =>
  (group ? within(screen.getByRole('group', { name: group })) : screen).getByRole('radio', {
    name,
  }) as HTMLInputElement;
const save = () => screen.getByRole('button', { name: 'Guardar' }) as HTMLButtonElement;

async function add(label: 'Líneas' | 'Velos', text: string) {
  const group = screen.getByRole('group', { name: label });
  fireEvent.input(within(group).getByLabelText('Nuevo tema'), { target: { value: text } });
  fireEvent.click(within(group).getByRole('button', { name: 'Añadir' }));
}

async function open(path = PATH) {
  const seated = await seat();
  renderApp(path, { auth: seated.auth, campaigns: seated.campaigns });
  await screen.findByRole('group', { name: 'Modo de juego' });
  return seated;
}

describe('access', () => {
  test('without accounts only the closed tavern message shows', async () => {
    renderApp(PATH, { features: { accounts: false } });
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe(
      'Ajustes de la mesa',
    );
    expect(screen.getByText(UNCONFIGURED_MESSAGE)).toBeTruthy();
  });

  test('signed out, it points at the sign in', async () => {
    renderApp(PATH);
    const link = await screen.findByRole('link', { name: 'entra primero' });
    expect(link.getAttribute('href')).toBe('/bedian/entrar');
  });

  test('is not in the navigation', async () => {
    await open();
    const nav = screen.getByRole('navigation', { name: 'Principal' });
    expect(within(nav).queryByRole('link', { name: 'Ajustes de la mesa' })).toBeNull();
  });

  test('has a way back to the table', async () => {
    await open();
    expect(screen.getByRole('link', { name: 'Volver a la mesa' }).getAttribute('href')).toBe(
      '/bedian/mesa',
    );
  });

  test('a failure to open the table is told in an alert', async () => {
    const { auth } = await seat();
    const campaigns = createFakeCampaignStore({ failWith: 'network' }).as(USER);
    renderApp(PATH, { auth, campaigns });
    expect((await screen.findByRole('alert')).textContent).toMatch(/cuervos/);
  });

  test('settings that cannot be read show the message of the failure', async () => {
    const { auth, campaigns } = await seat();
    renderApp(PATH, {
      auth,
      campaigns: { ...campaigns, getSettings: async () => ({ ok: false, error: 'forbidden' }) },
    });
    expect((await screen.findByRole('alert')).textContent).toMatch(/no está en tu estantería/);
  });

  test('leaving before the settings come back changes nothing', async () => {
    const { auth, campaigns } = await seat();
    let answer: (value: Awaited<ReturnType<CampaignAccess['getSettings']>>) => void = () => {};
    let asked = false;
    const { view } = renderApp(PATH, {
      auth,
      campaigns: {
        ...campaigns,
        getSettings: () =>
          new Promise((resolve) => {
            asked = true;
            answer = resolve;
          }),
      },
    });
    expect(await screen.findByText('Abriendo los ajustes…')).toBeTruthy();
    await waitFor(() => expect(asked).toBe(true));
    act(() => view.unmount());
    answer({ ok: false, error: 'network' });
    await Promise.resolve();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('the settings of a campaign by its id', () => {
  const OWN = '/bedian/campanas';

  test('a gm opens and saves the settings of their own campaign, with a way back to it', async () => {
    const seated = await seat();
    const created = await seated.campaigns.create('La mina');
    if (!created.ok) throw new Error('no campaign');
    renderApp(`${OWN}/${created.value.id}/ajustes`, {
      auth: seated.auth,
      campaigns: seated.campaigns,
    });
    await screen.findByRole('group', { name: 'Modo de juego' });
    expect(screen.getByRole('link', { name: 'Volver a la campaña' }).getAttribute('href')).toBe(
      `${OWN}/${created.value.id}`,
    );
    fireEvent.click(radio('Héroe'));
    fireEvent.click(save());
    expect(await screen.findByText('Ajustes guardados.')).toBeTruthy();
    expect((await stored(seated.campaigns, created.value.id)).playMode).toBe('heroe');
  });

  test('a player reads the settings of the campaign and cannot save', async () => {
    const seated = await seat();
    const id = seated.campaignStore.withPlayer('ben', USER);
    renderApp(`${OWN}/${id}/ajustes`, { auth: seated.auth, campaigns: seated.campaigns });
    await screen.findByRole('group', { name: 'Modo de juego' });
    expect(screen.getByText(PLAYER_NOTE)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Guardar' })).toBeNull();
  });

  test('an unknown campaign says it is not on the shelf', async () => {
    const seated = await seat();
    renderApp(`${OWN}/nope/ajustes`, { auth: seated.auth, campaigns: seated.campaigns });
    expect((await screen.findByRole('alert')).textContent).toMatch(/no está en tu estantería/);
  });

  test('someone else campaign looks the same as an unknown one', async () => {
    const seated = await seat();
    const id = seated.campaignStore.seedCampaign('ben', 'De Ben');
    renderApp(`${OWN}/${id}/ajustes`, { auth: seated.auth, campaigns: seated.campaigns });
    expect((await screen.findByRole('alert')).textContent).toMatch(/no está en tu estantería/);
  });

  test('the test table keeps its own route and way back', async () => {
    await open();
    expect(screen.getByRole('link', { name: 'Volver a la mesa' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Volver a la campaña' })).toBeNull();
  });
});

describe('the gm', () => {
  test('sees the defaults, each mode with its line, and Guardar off while nothing changed', async () => {
    await open();
    expect(radio('Normal', 'Modo de juego').checked).toBe(true);
    expect(radio('IA').checked).toBe(true);
    expect(radio('Metros (1,5 m por casilla)').checked).toBe(true);
    expect(radio('Breve (recomendado)').checked).toBe(true);
    expect((screen.getByLabelText(/Puede haber romance/) as HTMLInputElement).checked).toBe(false);
    expect(
      screen.getByText(/^Nadie muere\. .*segundas oportunidades.*Los compañeros colaboran/),
    ).toBeTruthy();
    expect(
      screen.getByText(
        /^Se puede morir, pero el máster avisa antes de lo mortal.*suelen seguir el plan del grupo\.$/,
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(
        /^Nadie se sale de su papel.*El máster no os protege.*la campaña termina\.$/,
      ),
    ).toBeTruthy();
    expect(save().disabled).toBe(true);
    expect(screen.queryByText(PLAYER_NOTE)).toBeNull();
  });

  test('saves the unit of the distances, and only that change enables Guardar', async () => {
    const { campaigns, id } = await open();
    expect(screen.getByRole('group', { name: 'Distancias' })).toBeTruthy();
    fireEvent.click(radio('Pies (5 pies por casilla)'));
    expect(save().disabled).toBe(false);
    fireEvent.click(save());
    expect(await screen.findByText('Ajustes guardados.')).toBeTruthy();
    expect((await stored(campaigns, id)).distanceUnit).toBe('ft');
    fireEvent.click(radio('Metros (1,5 m por casilla)'));
    expect(save().disabled).toBe(false);
    fireEvent.click(save());
    await waitFor(async () => expect((await stored(campaigns, id)).distanceUnit).toBe('m'));
  });

  test('saves the length of the replies of the AI, and only that change enables Guardar', async () => {
    const { campaigns, id } = await open();
    expect(screen.getByRole('group', { name: 'Largo de las respuestas de la IA' })).toBeTruthy();
    expect(
      screen.getByText('Cuánto escriben el máster y los compañeros IA cada vez que les toca.'),
    ).toBeTruthy();
    expect(save().disabled).toBe(true);
    fireEvent.click(radio('Detallado'));
    expect(save().disabled).toBe(false);
    fireEvent.click(save());
    expect(await screen.findByText('Ajustes guardados.')).toBeTruthy();
    expect((await stored(campaigns, id)).replyLength).toBe('detallado');
    fireEvent.click(radio('Normal', 'Largo de las respuestas de la IA'));
    fireEvent.click(save());
    await waitFor(async () => expect((await stored(campaigns, id)).replyLength).toBe('normal'));
  });

  test('saves the colours of the three bars, and only a change of colour enables Guardar', async () => {
    const { campaigns, id } = await open();
    const group = within(screen.getByRole('group', { name: 'Colores de las barras' }));
    const colour = (name: string) => group.getByLabelText(name) as HTMLInputElement;
    expect(colour('Primera barra').value).toBe(DEFAULT_BAR_COLORS[0]);
    expect(colour('Segunda barra').value).toBe(DEFAULT_BAR_COLORS[1]);
    expect(colour('Tercera barra').value).toBe(DEFAULT_BAR_COLORS[2]);
    expect(colour('Primera barra').getAttribute('aria-describedby')).toBe('bar-colors-hint');
    expect(save().disabled).toBe(true);
    fireEvent.input(colour('Segunda barra'), { target: { value: '#112233' } });
    expect(save().disabled).toBe(false);
    fireEvent.click(save());
    expect(await screen.findByText('Ajustes guardados.')).toBeTruthy();
    expect((await stored(campaigns, id)).barColors).toEqual([
      DEFAULT_BAR_COLORS[0],
      '#112233',
      DEFAULT_BAR_COLORS[2],
    ]);
    fireEvent.input(colour('Tercera barra'), { target: { value: '#445566' } });
    fireEvent.input(colour('Primera barra'), { target: { value: '#778899' } });
    fireEvent.click(save());
    await waitFor(async () =>
      expect((await stored(campaigns, id)).barColors).toEqual(['#778899', '#112233', '#445566']),
    );
  });

  test('saves the play mode, who runs the table and the romance', async () => {
    const { campaigns, id } = await open();
    fireEvent.click(radio('Héroe'));
    fireEvent.click(radio('Una persona'));
    fireEvent.click(screen.getByLabelText(/Puede haber romance/));
    expect(save().disabled).toBe(false);
    fireEvent.click(save());
    expect(await screen.findByText('Ajustes guardados.')).toBeTruthy();
    const now = await stored(campaigns, id);
    expect([now.playMode, now.gmMode, now.romance]).toEqual(['heroe', 'humano', true]);
    expect(save().disabled).toBe(true);
  });

  test('explains what lines, veils, romance and each way of directing are for', async () => {
    await open();
    const lines = screen.getByRole('group', { name: 'Líneas' });
    expect(
      within(lines).getByText(
        /^Lo que no queréis que aparezca nunca, ni de pasada.*Por ejemplo: arañas, maltrato animal\.$/,
      ),
    ).toBeTruthy();
    const veils = screen.getByRole('group', { name: 'Velos' });
    expect(
      within(veils).getByText(
        /^Lo que puede pasar en la historia, pero sin verse.*seguirá adelante\.$/,
      ),
    ).toBeTruthy();
    const romance = screen.getByLabelText(/Puede haber romance/);
    expect(romance.getAttribute('aria-describedby')).toBe('romance-hint');
    expect(document.getElementById('romance-hint')?.textContent).toMatch(
      /^Si lo marcas, puede surgir el amor.*lo esquivan\.$/,
    );
    expect(screen.getByText(/^La IA hace de máster: narra, da voz a los personajes/)).toBeTruthy();
    expect(
      screen.getByText('Una persona de la mesa hace de máster y la IA no narra.'),
    ).toBeTruthy();
    expect(
      screen.getByText(
        /^Cómo se juega en esta mesa y qué temas no queréis ver\..*cuando haga falta\.$/,
      ),
    ).toBeTruthy();
  });

  test('adds lines and veils, cleaned of blanks and repeats, and saves them', async () => {
    const { campaigns, id } = await open();
    await add('Líneas', '  Arañas ');
    await add('Líneas', 'Arañas ');
    const lines = screen.getByRole('group', { name: 'Líneas' });
    const input = within(lines).getByLabelText('Nuevo tema') as HTMLInputElement;
    expect(
      within(lines).getByText('Ese tema ya está en la lista: con una vez basta.'),
    ).toBeTruthy();
    expect(input.value).toBe('Arañas');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(input);
    await add('Líneas', '   ');
    expect(within(lines).queryByText(/con una vez basta/)).toBeNull();
    await add('Velos', 'Duelos');
    expect(within(lines).getAllByRole('listitem').length).toBe(1);
    expect(input.value).toBe('');
    fireEvent.click(save());
    await screen.findByText('Ajustes guardados.');
    const now = await stored(campaigns, id);
    expect([now.lines, now.veils]).toEqual([['Arañas'], ['Duelos']]);
  });

  test('Enter in the field adds the item and does not save the form', async () => {
    const { campaignStore } = await open();
    const input = within(screen.getByRole('group', { name: 'Líneas' })).getByLabelText(
      'Nuevo tema',
    );
    fireEvent.input(input, { target: { value: 'Ruido' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getByText('Ruido')).toBeTruthy();
    fireEvent.keyDown(input, { key: 'a' });
    expect(campaignStore.calls.some((call) => call.startsWith('setTableSettings'))).toBe(false);
  });

  test('removes an item with a button named after it, and the removal saves', async () => {
    const { campaigns, id } = await open();
    await add('Líneas', 'Arañas');
    await add('Líneas', 'Sangre');
    fireEvent.click(screen.getByRole('button', { name: 'Quitar «Arañas»' }));
    expect(screen.queryByText('Arañas')).toBeNull();
    expect(screen.getByText('Sangre')).toBeTruthy();
    fireEvent.click(save());
    await screen.findByText('Ajustes guardados.');
    expect((await stored(campaigns, id)).lines).toEqual(['Sangre']);
  });

  test('accepts the tenth item and then refuses the eleventh', async () => {
    await open();
    for (let n = 1; n <= 10; n++) await add('Líneas', `tema ${n}`);
    const group = screen.getByRole('group', { name: 'Líneas' });
    expect(within(group).getAllByRole('listitem').length).toBe(10);
    const button = within(group).getByRole('button', { name: 'Añadir' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(within(group).getByText('La lista está llena.')).toBeTruthy();
    const input = within(group).getByLabelText('Nuevo tema');
    fireEvent.input(input, { target: { value: 'tema 11' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(within(group).getAllByRole('listitem').length).toBe(10);
    fireEvent.click(within(group).getByRole('button', { name: 'Quitar «tema 1»' }));
    expect(button.disabled).toBe(false);
  });

  test('120 characters go in and 121 are refused with a message, never cut short', async () => {
    await open();
    const group = screen.getByRole('group', { name: 'Líneas' });
    const input = within(group).getByLabelText('Nuevo tema') as HTMLInputElement;
    expect(input.hasAttribute('maxlength')).toBe(false);
    await add('Líneas', 'x'.repeat(121));
    expect(within(group).queryAllByRole('listitem').length).toBe(0);
    const message = within(group).getByText(/demasiado largo/);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toContain(message.id);
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe('x'.repeat(121));
    await add('Líneas', 'y'.repeat(120));
    expect(within(group).getAllByRole('listitem').length).toBe(1);
    expect(within(group).queryByText(/demasiado largo/)).toBeNull();
  });

  test('removing an item clears an old complaint', async () => {
    await open();
    await add('Líneas', 'uno');
    await add('Líneas', 'x'.repeat(121));
    fireEvent.click(screen.getByRole('button', { name: 'Quitar «uno»' }));
    expect(screen.queryByText(/demasiado largo/)).toBeNull();
  });

  test('changing a field after saving takes the confirmation away', async () => {
    await open();
    fireEvent.click(radio('Fácil'));
    fireEvent.click(save());
    await screen.findByText('Ajustes guardados.');
    fireEvent.click(radio('Héroe'));
    expect(screen.queryByText('Ajustes guardados.')).toBeNull();
  });

  test('a copilot can be chosen and saved, with its line read by the radio', async () => {
    const { auth, campaigns, id } = await seat();
    renderApp(PATH, { auth, campaigns });
    await screen.findByRole('group', { name: 'Modo de juego' });
    const copilot = radio('Copiloto');
    expect(copilot.disabled).toBe(false);
    expect(copilot.checked).toBe(false);
    expect(copilot.getAttribute('aria-describedby')).toBe('gm-mode-copiloto-line');
    expect(screen.getByText(/aprueba, corrige o descarta cada propuesta/)).toBeTruthy();
    fireEvent.click(copilot);
    fireEvent.click(save());
    expect(await screen.findByText('Ajustes guardados.')).toBeTruthy();
    expect((await stored(campaigns, id)).gmMode).toBe('copiloto');
  });

  test('a failed save says why, focuses the message and leaves the form usable', async () => {
    const { auth, campaigns } = await seat();
    let calls = 0;
    const flaky: CampaignAccess = {
      ...campaigns,
      setTableSettings: (id, settings) =>
        ++calls === 1
          ? Promise.resolve({ ok: false, error: 'network' })
          : campaigns.setTableSettings(id, settings),
    };
    renderApp(PATH, { auth, campaigns: flaky });
    await screen.findByRole('group', { name: 'Modo de juego' });
    fireEvent.click(radio('Héroe'));
    fireEvent.click(save());
    const message = await screen.findByText(/Los cuervos mensajeros/);
    await waitFor(() => expect(document.activeElement).toBe(message));
    expect(save().disabled).toBe(false);
    expect(radio('Héroe').checked).toBe(true);
    fireEvent.click(save());
    expect(await screen.findByText('Ajustes guardados.')).toBeTruthy();
    expect(screen.queryByText(/Los cuervos mensajeros/)).toBeNull();
  });

  test('a refusal because the gm role was lost is told with the forbidden message', async () => {
    const { auth, campaigns } = await seat();
    renderApp(PATH, {
      auth,
      campaigns: {
        ...campaigns,
        setTableSettings: async () => ({ ok: false, error: 'forbidden' }),
      },
    });
    await screen.findByRole('group', { name: 'Modo de juego' });
    fireEvent.click(radio('Fácil'));
    fireEvent.click(save());
    expect(await screen.findByText(/Esa decisión es del máster/)).toBeTruthy();
  });

  test('while saving, Guardar is off and a second submit is ignored', async () => {
    const { auth, campaigns } = await seat();
    let release: () => void = () => {};
    let calls = 0;
    const slow: CampaignAccess = {
      ...campaigns,
      setTableSettings: async (id, settings) => {
        calls++;
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return campaigns.setTableSettings(id, settings);
      },
    };
    renderApp(PATH, { auth, campaigns: slow });
    await screen.findByRole('group', { name: 'Modo de juego' });
    fireEvent.click(radio('Fácil'));
    fireEvent.click(save());
    await waitFor(() => expect(save().disabled).toBe(true));
    fireEvent.submit(save().closest('form') as HTMLFormElement);
    expect(calls).toBe(1);
    act(() => release());
    expect(await screen.findByText('Ajustes guardados.')).toBeTruthy();
  });
});

const PLAYER_NOTE = 'Solo el máster de la mesa puede cambiar estos ajustes.';

describe('a player', () => {
  async function asPlayer() {
    const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
    await auth.signIn('ana@example.com', 'secret123');
    const store = createFakeCampaignStore();
    const gmSide = store.as('user-boss');
    const sandbox = await gmSide.ensureSandbox('srd-5.2');
    if (!sandbox.ok) throw new Error('no sandbox');
    store.addPlayer(sandbox.value.id, USER);
    await gmSide.setTableSettings(sandbox.value.id, {
      playMode: 'heroe',
      gmMode: 'humano',
      lines: ['Arañas'],
      veils: ['Duelos'],
      romance: true,
      distanceUnit: 'ft',
      replyLength: 'breve',
      barColors: DEFAULT_BAR_COLORS,
    });
    const own = store.as(USER);
    // The player's own sandbox call would create another table, so the page is given the shared one.
    const campaigns: CampaignAccess = {
      ...own,
      ensureSandbox: async () => ({
        ok: true,
        value: {
          id: sandbox.value.id,
          title: 'Mesa',
          profileId: 'srd-5.2',
          kind: 'sandbox',
          createdAt: '',
        },
      }),
    };
    renderApp(PATH, { auth, campaigns });
    await screen.findByRole('group', { name: 'Modo de juego' });
    return { store };
  }

  test('sees every setting but cannot change any, and has no Guardar', async () => {
    await asPlayer();
    expect(screen.getByText(PLAYER_NOTE)).toBeTruthy();
    expect(radio('Héroe').checked).toBe(true);
    expect(radio('Una persona').checked).toBe(true);
    expect(radio('Pies (5 pies por casilla)').checked).toBe(true);
    expect(screen.getByText('Arañas')).toBeTruthy();
    expect(screen.getByText('Duelos')).toBeTruthy();
    expect((screen.getByLabelText(/Puede haber romance/) as HTMLInputElement).checked).toBe(true);
    const form = within(screen.getByRole('main'));
    for (const control of [
      ...form.getAllByRole('radio'),
      form.getByRole('checkbox'),
      ...form.getAllByRole('textbox'),
      ...form.getAllByRole('button'),
    ]) {
      expect(control.closest('fieldset[disabled]')).not.toBeNull();
    }
    expect(screen.queryByRole('button', { name: 'Guardar' })).toBeNull();
  });
});

import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { UNCONFIGURED_MESSAGE } from '../../../src/application/auth/messages';
import type { CampaignAccess } from '../../../src/application/campaign/CampaignAccess';
import type { CampaignSeats, Seat } from '../../../src/application/campaign/CampaignSeats';
import type { DiceGateway } from '../../../src/application/dice/DiceGateway';
import { DEFAULT_BAR_COLORS } from '../../../src/domain/campaign/barColors';
import { createFakeAccount } from '../../fakes/fakeAccount';
import { createFakeAuth } from '../../fakes/fakeAuth';
import { createFakeCampaignStore } from '../../fakes/fakeCampaigns';
import { createFakeCharacterStore } from '../../fakes/fakeCharacters';
import { createFakeDiceStore } from '../../fakes/fakeDice';
import { createFakeGameLog } from '../../fakes/fakeGameLog';
import { createFakeSeatStore } from '../../fakes/fakeSeats';
import { createFakeTableEvents } from '../../fakes/fakeTableEvents';
import { createFakeTurn, turnState } from '../../fakes/fakeTurn';
import { isLocked } from '../dice/fixtures';
import { renderApp } from '../renderApp';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const USER = 'user-ana@example.com';

async function seat() {
  const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
  await auth.signIn('ana@example.com', 'secret123');
  const campaignStore = createFakeCampaignStore();
  const campaigns = campaignStore.as(USER);
  const sandbox = await campaigns.ensureSandbox('srd-5.2');
  if (!sandbox.ok) throw new Error('no sandbox');
  const diceStore = createFakeDiceStore();
  diceStore.rolls.addMember(sandbox.value.id, USER, 'gm');
  return {
    auth,
    campaigns,
    campaignStore,
    diceStore,
    dice: diceStore.as(USER),
    id: sandbox.value.id,
  };
}

function reduceMotion() {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} })),
  );
}

describe('the round', () => {
  const NOTE = 'Se tendrá en cuenta en la próxima respuesta del máster';

  test('is on a banner above the chat, with the note for the chat once it is past the players', async () => {
    const { auth, campaigns } = await seat();
    const turn = createFakeTurn(turnState({ phase: 'gm', gmStep: 'ai', openedBy: 'other' }));
    renderApp('/bedian/mesa', { auth, campaigns, turn });
    expect(await screen.findByText('El máster está pensando…')).toBeTruthy();
    expect(screen.getByText(NOTE)).toBeTruthy();
  });

  test('asks the players what they do when it is their turn, and the chat has no note', async () => {
    const { auth, campaigns } = await seat();
    renderApp('/bedian/mesa', { auth, campaigns });
    expect(await screen.findByText('Os toca: ¿qué hacéis?')).toBeTruthy();
    expect(screen.queryByText(NOTE)).toBeNull();
  });

  test('is told to the game master of a table run by a person, who can say they have answered', async () => {
    const { auth, campaigns } = await seat();
    const turn = createFakeTurn(turnState({ phase: 'gm', gmStep: 'person', round: 2 }));
    renderApp('/bedian/mesa', { auth, campaigns, turn });
    fireEvent.click(await screen.findByRole('button', { name: 'He terminado de responder' }));
    await waitFor(() => expect(turn.calls).toContain('end:2'));
  });
});

function narrowScreen() {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query) =>
      ({
        matches: false,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  );
}

const shownPanels = () =>
  [...document.querySelectorAll('.table-panel')]
    .filter((panel) => panel.getAttribute('data-shown') === 'true')
    .map((panel) => panel.id);

describe('the layout of the table', () => {
  test('with room, the board is a column of its own beside the chat, and there is nothing to choose between', async () => {
    const { auth, campaigns } = await seat();
    renderApp('/bedian/mesa', { auth, campaigns });
    await screen.findByRole('heading', { level: 2, name: 'Conversación de la mesa' });
    expect(screen.queryAllByRole('tab')).toEqual([]);
    expect(shownPanels()).toEqual(['table-panel-board', 'table-panel-chat']);
    expect(screen.getByRole('region', { name: 'Tablero' }).id).toBe('table-panel-board');
    expect(screen.getByRole('region', { name: 'Chat' }).id).toBe('table-panel-chat');
    const stage = document.querySelector('.table-stage') as HTMLElement;
    expect(stage.children[0]?.className).toBe('turn-banner');
  });

  test('the dice are in the chat, behind its «Tirada» mode, and there is no tab for them', async () => {
    const { auth, campaigns } = await seat();
    renderApp('/bedian/mesa', { auth, campaigns });
    expect(await screen.findByRole('heading', { level: 2, name: 'Bandeja de dados' })).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 2, name: 'Dados y tiradas' })).toBeNull();
    const rolling = document.querySelector('.chat-rolling') as HTMLElement;
    expect(rolling.dataset.shown).toBe('false');
    fireEvent.click(screen.getByLabelText('Hacer una tirada de dados'));
    expect(rolling.dataset.shown).toBe('true');
    expect(rolling.closest('#table-panel-chat')).toBeTruthy();
  });

  test('narrow, the board is a tab too, and it opens first', async () => {
    narrowScreen();
    const { auth, campaigns } = await seat();
    renderApp('/bedian/mesa', { auth, campaigns });
    await screen.findByRole('heading', { level: 2, name: 'Bandeja de dados' });
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Tablero', 'Chat']);
    expect(shownPanels()).toEqual(['table-panel-board']);
    expect(screen.getByRole('tabpanel', { name: 'Tablero' }).id).toBe('table-panel-board');
  });

  test('narrow, the other tabs keep their panel mounted, with the draft in it', async () => {
    narrowScreen();
    const { auth, campaigns } = await seat();
    renderApp('/bedian/mesa', { auth, campaigns });
    fireEvent.click(await screen.findByRole('tab', { name: 'Chat' }));
    expect(shownPanels()).toEqual(['table-panel-chat']);
    fireEvent.input(screen.getByLabelText('Tu mensaje'), { target: { value: 'Borrador' } });
    fireEvent.click(screen.getByRole('tab', { name: 'Tablero' }));
    expect(shownPanels()).toEqual(['table-panel-board']);
    expect((screen.getByLabelText('Tu mensaje') as HTMLTextAreaElement).value).toBe('Borrador');
    expect(screen.getByRole('tab', { name: 'Tablero', selected: true })).toBeTruthy();
  });

  test('narrow, lines that come to the chat while it is out of sight are counted on its tab until it is opened', async () => {
    narrowScreen();
    const events = createFakeTableEvents();
    const { auth, campaigns, id } = await seat();
    const log = createFakeGameLog();
    log.seat(id, USER, 'gm');
    renderApp('/bedian/mesa', { auth, campaigns, gameLog: log.as(USER), tableEvents: events });
    await screen.findByRole('heading', { level: 2, name: 'Bandeja de dados' });
    await waitFor(() => expect(events.watching(id)).toBeGreaterThan(0));
    await log.store.append({
      campaignId: id,
      actor: { kind: 'person', userId: 'someone-else' },
      kind: 'message',
      body: { style: 'speech', text: 'Buenas' },
      visibility: 'all',
      audienceUserId: null,
      requestKey: null,
    });
    act(() => events.emit(id, { kind: 'events' }));
    expect(await screen.findByRole('tab', { name: 'Chat, 1 sin leer' })).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: /Chat/ }));
    expect(screen.getByRole('tab', { name: 'Chat' })).toBeTruthy();
  });
});

describe('access', () => {
  test('without accounts configured only the closed tavern message shows', async () => {
    renderApp('/bedian/mesa', { features: { accounts: false } });
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Mesa');
    expect(screen.getByText(UNCONFIGURED_MESSAGE)).toBeTruthy();
    expect(screen.queryByText('Bandeja de dados')).toBeNull();
  });

  test('shows only the heading until the session is known', async () => {
    const auth = { ...createFakeAuth({}), onSessionChange: () => () => {} };
    renderApp('/bedian/mesa', { auth: auth as never });
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Mesa');
    expect(screen.queryByRole('link', { name: 'entra primero' })).toBeNull();
    expect(screen.queryByText('Bandeja de dados')).toBeNull();
  });

  test('a signed out visit is sent to sign in', async () => {
    renderApp('/bedian/mesa');
    const link = await screen.findByRole('link', { name: 'entra primero' });
    expect(link.getAttribute('href')).toBe('/bedian/entrar');
    expect(link.parentElement?.textContent).toBe(
      'La puerta está cerrada: entra primero para sentarte a la mesa.',
    );
    expect(screen.queryByText('Bandeja de dados')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Mesa' })).toBeNull();
  });

  test('signed in, the navigation has no entry for the table: Tus partidas leads to it', async () => {
    const { auth, campaigns } = await seat();
    renderApp('/bedian/mesa', { auth, campaigns });
    const nav = screen.getByRole('navigation', { name: 'Principal' });
    await within(nav).findByRole('link', { name: 'Tus partidas' });
    expect(within(nav).queryByRole('link', { name: 'Mesa' })).toBeNull();
  });
});

describe('the sandbox', () => {
  test('is prepared first, and the tray opens once the campaign is known', async () => {
    const { auth, campaigns, campaignStore } = await seat();
    renderApp('/bedian/mesa', { auth, campaigns });
    expect(await screen.findByText('Preparando la mesa…')).toBeTruthy();
    expect(await screen.findByRole('heading', { level: 2, name: 'Bandeja de dados' })).toBeTruthy();
    expect(campaignStore.calls.filter((c) => c === `ensureSandbox:${USER}`).length).toBeGreaterThan(
      1,
    );
  });

  test('shows the lead of the page', async () => {
    const { auth, campaigns } = await seat();
    renderApp('/bedian/mesa', { auth, campaigns });
    expect(
      await screen.findByText(
        'Tira los dados y deja constancia: cada tirada la decide el servidor, no el dado de la pantalla.',
      ),
    ).toBeTruthy();
  });

  test('does not touch the page if it was left before the campaign came', async () => {
    const { auth } = await seat();
    let answer: (value: Awaited<ReturnType<CampaignAccess['ensureSandbox']>>) => void = () => {};
    const campaigns: CampaignAccess = {
      create: async () => ({ ok: false, error: 'unknown' }),
      listMine: async () => ({ ok: false, error: 'unknown' }),
      ensureSandbox: () => new Promise((resolve) => (answer = resolve)),
      getSettings: async () => ({ ok: false, error: 'unknown' }),
      setPhysicalDice: async () => ({ ok: false, error: 'unknown' }),
      setTableSettings: async () => ({ ok: false, error: 'unknown' }),
      deleteCampaign: async () => ({ ok: false, error: 'unknown' }),
      leaveCampaign: async () => ({ ok: false, error: 'unknown' }),
      exportAll: async () => ({ ok: false, error: 'unknown' }),
    };
    const { view } = renderApp('/bedian/mesa', { auth, campaigns });
    await screen.findByText('Preparando la mesa…');
    act(() => view.unmount());
    answer({ ok: false, error: 'network' });
    await Promise.resolve();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test.each([
    ['too_many', /La estantería de campañas está llena/],
    ['network', /Los cuervos mensajeros no llegan/],
  ] as const)('a failure (%s) is told in an alert and shows no tray', async (error, message) => {
    const { auth } = await seat();
    const campaigns: CampaignAccess = {
      create: async () => ({ ok: false, error }),
      listMine: async () => ({ ok: false, error }),
      ensureSandbox: async () => ({ ok: false, error }),
      getSettings: async () => ({ ok: false, error }),
      setPhysicalDice: async () => ({ ok: false, error }),
      setTableSettings: async () => ({ ok: false, error }),
      deleteCampaign: async () => ({ ok: false, error }),
      leaveCampaign: async () => ({ ok: false, error }),
      exportAll: async () => ({ ok: false, error }),
    };
    renderApp('/bedian/mesa', { auth, campaigns });
    expect((await screen.findByRole('alert')).textContent).toMatch(message);
    expect(screen.queryByText('Bandeja de dados')).toBeNull();
  });
});

describe('a roll at the table', () => {
  test('locks the tray while the server answers, then writes the card in the log; with no board there is no die', async () => {
    reduceMotion();
    const { auth, campaigns, diceStore, id } = await seat();
    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    const real = diceStore.as(USER);
    const dice: DiceGateway = {
      roll: async (request) => {
        await held;
        return real.roll(request);
      },
      reveal: real.reveal,
      readSecret: real.readSecret,
      listTable: real.listTable,
      tableDieColors: real.tableDieColors,
      exportMine: real.exportMine,
      exportSecretsMine: real.exportSecretsMine,
    };
    renderApp('/bedian/mesa', { auth, campaigns, dice });
    fireEvent.input(await screen.findByLabelText('¿Para qué es?'), { target: { value: 'Ataque' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tirar un d8' }));
    await waitFor(() => expect(screen.getByText('Tirando…')).toBeTruthy());
    expect(document.querySelector('.flat-die')).toBeNull();
    expect(screen.queryByText('Aún no ha rodado ningún dado en esta sesión.')).toBeTruthy();
    for (const button of screen.getAllByRole('button')) {
      if (button.closest('.dice-tray')) expect(isLocked(button)).toBe(true);
    }
    release();
    const log = screen.getByRole('log', { name: 'Tiradas' });
    await waitFor(() => expect(within(log).getByText('Ataque')).toBeTruthy());
    expect(within(log).getByText('ana')).toBeTruthy();
    expect(log.querySelector('.roll-card-total')?.textContent).toBe('Total: 2');
    expect(diceStore.rolls.rows[0]?.campaign_id).toBe(id);
    expect(screen.queryByText('Aún no ha rodado ningún dado en esta sesión.')).toBeNull();
    await waitFor(() =>
      expect(isLocked(screen.getByRole('button', { name: 'Tirar' }))).toBe(false),
    );
  });

  test('keeps the newest roll first in the log', async () => {
    reduceMotion();
    const { auth, campaigns, dice } = await seat();
    renderApp('/bedian/mesa', { auth, campaigns, dice });
    for (const label of ['Tirar un d6', 'Tirar un d20']) {
      fireEvent.click(await screen.findByRole('button', { name: label }));
      await waitFor(() =>
        expect(isLocked(screen.getByRole('button', { name: 'Tirar un d6' }))).toBe(false),
      );
    }
    const specs = [...document.querySelectorAll('.roll-card code')].map((n) => n.textContent);
    expect(specs).toEqual(['1d20', '1d6']);
  });

  test('says "Tú" when the profile has no name yet', async () => {
    reduceMotion();
    const { auth, campaigns, dice } = await seat();
    const account = createFakeAccount({ failWith: 'network' });
    renderApp('/bedian/mesa', { auth, campaigns, dice, account });
    fireEvent.click(await screen.findByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() =>
      expect(document.querySelector('.roll-card-head strong')?.textContent).toBe('Tú'),
    );
  });

  test('a failed roll tells why, clears the die and lets the person try again', async () => {
    reduceMotion();
    const { auth, campaigns, diceStore } = await seat();
    const dice: DiceGateway = {
      ...diceStore.as(USER),
      roll: async () => ({ ok: false, error: 'rate_limited' }),
    };
    renderApp('/bedian/mesa', { auth, campaigns, dice });
    fireEvent.click(await screen.findByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe(
        'Has agitado el cubilete demasiado deprisa: espera un momento antes de volver a tirar.',
      ),
    );
    expect(isLocked(screen.getByRole('button', { name: 'Tirar' }))).toBe(false);
    expect(document.querySelector('.roll-card')).toBeNull();
  });

  test('a roll with no board to throw the die over goes straight to the log', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { auth, campaigns, dice } = await seat();
    renderApp('/bedian/mesa', { auth, campaigns, dice });
    fireEvent.click(await screen.findByRole('button', { name: 'Tirar un d20' }));
    await waitFor(() => expect(document.querySelector('.roll-card')).not.toBeNull(), {
      timeout: 5000,
    });
    expect(document.querySelector('canvas')).toBeNull();
    expect(document.querySelector('.flat-die')).toBeNull();
  });
});

describe('a hidden roll at the table', () => {
  const choose = async (label: string, die = 'Tirar un d6') => {
    fireEvent.click(await screen.findByRole('radio', { name: label }));
    fireEvent.click(screen.getByRole('button', { name: die }));
  };

  test('is thrown only for the roller, from the secret: the card keeps the secret, an «Oculta» badge and the seal', async () => {
    reduceMotion();
    const { auth, campaigns, dice, diceStore } = await seat();
    renderApp('/bedian/mesa', { auth, campaigns, dice });
    await choose('Para el máster');
    const log = screen.getByRole('log', { name: 'Tiradas' });
    await waitFor(() => expect(log.querySelector('.roll-card')).not.toBeNull());
    expect(log.querySelector('.roll-card-total')?.textContent).toBe('Total: 2');
    expect([...log.querySelectorAll('.roll-badge')].map((n) => n.textContent?.trim())).toContain(
      'Oculta',
    );
    expect(diceStore.rolls.rows[0]?.total).toBeNull();
    expect(isLocked(screen.getByRole('button', { name: 'Tirar' }))).toBe(false);
    await waitFor(() =>
      expect(log.querySelector('.roll-seal')?.getAttribute('data-seal')).toBe('verified'),
    );
  });

  test('a roll for oneself has no «Revelar» button, a gm roll has', async () => {
    reduceMotion();
    const { auth, campaigns, dice } = await seat();
    renderApp('/bedian/mesa', { auth, campaigns, dice });
    await choose('Solo para mí');
    await waitFor(() => expect(document.querySelector('.roll-card')).not.toBeNull());
    expect(screen.queryByRole('button', { name: /Revelar/ })).toBeNull();
    await waitFor(() =>
      expect(isLocked(screen.getByRole('button', { name: 'Tirar un d6' }))).toBe(false),
    );
    await choose('Para el máster', 'Tirar un d8');
    await waitFor(() => expect(screen.getByRole('button', { name: /Revelar/ })).toBeTruthy());
    expect(screen.getAllByRole('button', { name: /Revelar/ })).toHaveLength(1);
  });

  test('is revealed with the button: the card keeps its seal, loses «Oculta» and shows the public result', async () => {
    reduceMotion();
    const { auth, campaigns, dice, diceStore } = await seat();
    renderApp('/bedian/mesa', { auth, campaigns, dice });
    await choose('Para el máster');
    fireEvent.click(await screen.findByRole('button', { name: /Revelar/ }));
    await waitFor(() => expect(diceStore.rolls.rows[0]?.total).toBe(2));
    await waitFor(() => expect(screen.queryByRole('button', { name: /Revelar/ })).toBeNull());
    const card = document.querySelector('.roll-card') as Element;
    expect(card.querySelector('.roll-card-total')?.textContent).toBe('Total: 2');
    expect(
      [...card.querySelectorAll('.roll-badge')].map((n) => n.textContent?.trim()),
    ).not.toContain('Oculta');
    await waitFor(() =>
      expect(card.querySelector('.roll-seal')?.textContent).toContain('Sellada y comprobada'),
    );
    expect(document.querySelector('.form-error')).toBeNull();
  });

  test('revealing one roll leaves the other cards as they were', async () => {
    reduceMotion();
    const { auth, campaigns, dice } = await seat();
    renderApp('/bedian/mesa', { auth, campaigns, dice });
    await choose('Para el máster');
    await waitFor(() => expect(document.querySelectorAll('.roll-card')).toHaveLength(1));
    await waitFor(() =>
      expect(isLocked(screen.getByRole('button', { name: 'Tirar un d6' }))).toBe(false),
    );
    fireEvent.click(screen.getByRole('radio', { name: 'Pública' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() => expect(document.querySelectorAll('.roll-card')).toHaveLength(2));
    fireEvent.click(screen.getByRole('button', { name: /Revelar/ }));
    await waitFor(() => expect(screen.queryByRole('button', { name: /Revelar/ })).toBeNull());
    expect(document.querySelectorAll('.roll-card')).toHaveLength(2);
    expect(document.querySelectorAll('.roll-seal')).toHaveLength(1);
  });

  test('a reveal that fails says why and leaves the card sealed', async () => {
    reduceMotion();
    const { auth, campaigns, diceStore } = await seat();
    const dice: DiceGateway = {
      ...diceStore.as(USER),
      reveal: async () => ({ ok: false, error: 'forbidden' }),
    };
    renderApp('/bedian/mesa', { auth, campaigns, dice });
    await choose('Para el máster');
    fireEvent.click(await screen.findByRole('button', { name: /Revelar/ }));
    await waitFor(() =>
      expect(document.querySelector('.form-error')?.textContent).toMatch(/Ese secreto no es tuyo/),
    );
    expect(document.querySelector('.form-error')?.getAttribute('role')).toBe('alert');
    expect(screen.getByRole('button', { name: /Revelar/ })).toBeTruthy();
  });

  test('a secret that cannot be read leaves a sealed card with no result', async () => {
    reduceMotion();
    const { auth, campaigns, diceStore } = await seat();
    const dice: DiceGateway = {
      ...diceStore.as(USER),
      readSecret: async () => ({ ok: false, error: 'network' }),
    };
    renderApp('/bedian/mesa', { auth, campaigns, dice });
    await choose('Solo para mí');
    await waitFor(() => expect(document.querySelector('.roll-card')).not.toBeNull());
    expect(document.querySelector('.roll-card')?.textContent).toContain('Tirada oculta');
    expect(document.querySelector('.roll-card-total')).toBeNull();
  });

  test('a roll with nothing to read leaves a sealed card too', async () => {
    reduceMotion();
    const { auth, campaigns, diceStore } = await seat();
    const dice: DiceGateway = {
      ...diceStore.as(USER),
      readSecret: async () => ({ ok: true, value: null }),
    };
    renderApp('/bedian/mesa', { auth, campaigns, dice });
    await choose('Solo para mí');
    await waitFor(() => expect(document.querySelector('.roll-card')).not.toBeNull());
    expect(document.querySelector('.roll-card')?.textContent).toContain('Tirada oculta');
  });
});

describe('physical dice at the table', () => {
  const SWITCH = 'Permitir dados físicos en esta mesa';

  async function table(options: { mirror?: boolean } = {}) {
    reduceMotion();
    const seated = await seat();
    // The tray's server and the campaign store are two fakes: the gm's switch has to reach both.
    const campaigns: CampaignAccess = {
      ...seated.campaigns,
      setPhysicalDice: async (campaignId, allowed) => {
        const result = await seated.campaigns.setPhysicalDice(campaignId, allowed);
        if (result.ok && options.mirror !== false) {
          seated.diceStore.rolls.setPhysicalDice(campaignId, allowed);
        }
        return result;
      },
    };
    return { ...seated, campaigns };
  }

  test('the gm sees the switch off, and the tray does not offer real dice', async () => {
    const { auth, campaigns, dice } = await table();
    renderApp('/bedian/mesa', { auth, campaigns, dice });
    const box = (await screen.findByLabelText(SWITCH)) as HTMLInputElement;
    expect(box.checked).toBe(false);
    expect(screen.queryByRole('checkbox', { name: /Dado físico/ })).toBeNull();
  });

  test('turning the switch on offers the real dice and writes down a roll with no stage', async () => {
    const { auth, campaigns, dice, campaignStore, diceStore, id } = await table();
    renderApp('/bedian/mesa', { auth, campaigns, dice });
    fireEvent.click(await screen.findByLabelText(SWITCH));
    expect(await screen.findByRole('checkbox', { name: /Dado físico/ })).toBeTruthy();
    expect(campaignStore.calls).toContain(`setPhysicalDice:${USER}`);
    expect((screen.getByLabelText(SWITCH) as HTMLInputElement).checked).toBe(true);

    fireEvent.click(screen.getByRole('checkbox', { name: /Dado físico/ }));
    fireEvent.input(screen.getByLabelText('Notación'), { target: { value: '2d6+3' } });
    fireEvent.input(screen.getByLabelText('d6 n.º 1'), { target: { value: '4' } });
    fireEvent.input(screen.getByLabelText('d6 n.º 2'), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Anotar tirada' }));

    const log = screen.getByRole('log', { name: 'Tiradas' });
    await waitFor(() => expect(within(log).getByText('dado físico')).toBeTruthy());
    expect(log.querySelector('.roll-card-total')?.textContent).toBe('Total: 12');
    expect(document.querySelector('.flat-die')).toBeNull();
    expect(diceStore.rolls.rows[0]).toMatchObject({
      campaign_id: id,
      source: 'physical',
      visibility: 'public',
      anim_seed: 0,
    });
    await waitFor(() =>
      expect(isLocked(screen.getByRole('button', { name: 'Anotar tirada' }))).toBe(false),
    );
  });

  test('turning it off takes the real dice away again, and the roll already made stays', async () => {
    const { auth, campaigns, dice } = await table();
    renderApp('/bedian/mesa', { auth, campaigns, dice });
    fireEvent.click(await screen.findByLabelText(SWITCH));
    fireEvent.click(await screen.findByRole('checkbox', { name: /Dado físico/ }));
    fireEvent.input(screen.getByLabelText('Notación'), { target: { value: '1d6' } });
    fireEvent.input(screen.getByLabelText('d6 n.º 1'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Anotar tirada' }));
    await waitFor(() => expect(document.querySelector('.roll-physical')).not.toBeNull());
    fireEvent.click(screen.getByLabelText(SWITCH));
    await waitFor(() => expect(screen.queryByRole('checkbox', { name: /Dado físico/ })).toBeNull());
    expect((screen.getByLabelText(SWITCH) as HTMLInputElement).checked).toBe(false);
    expect(document.querySelector('.roll-physical')).not.toBeNull();
  });

  test('the table already allowing them shows the switch on from the start', async () => {
    const { auth, campaigns, dice, campaignStore, id } = await table();
    await campaignStore.as(USER).setPhysicalDice(id, true);
    renderApp('/bedian/mesa', { auth, campaigns, dice });
    await waitFor(() =>
      expect((screen.getByLabelText(SWITCH) as HTMLInputElement).checked).toBe(true),
    );
    expect(screen.getByRole('checkbox', { name: /Dado físico/ })).toBeTruthy();
  });

  test('the server saying no, because the gm turned it off elsewhere, is told in the tray', async () => {
    const { auth, campaigns, dice } = await table({ mirror: false });
    renderApp('/bedian/mesa', { auth, campaigns, dice });
    fireEvent.click(await screen.findByLabelText(SWITCH));
    fireEvent.click(await screen.findByRole('checkbox', { name: /Dado físico/ }));
    fireEvent.input(screen.getByLabelText('Notación'), { target: { value: '1d6' } });
    fireEvent.input(screen.getByLabelText('d6 n.º 1'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Anotar tirada' }));
    await waitFor(() =>
      expect(screen.getByText('En esta mesa solo cuentan los dados del servidor.')).toBeTruthy(),
    );
    expect(document.querySelector('.roll-card')).toBeNull();
  });

  test('a switch that cannot be saved says why and stays as it was', async () => {
    const { auth, campaigns, dice } = await table();
    const failing: CampaignAccess = {
      ...campaigns,
      setPhysicalDice: async () => ({ ok: false, error: 'forbidden' }),
    };
    renderApp('/bedian/mesa', { auth, campaigns: failing, dice });
    fireEvent.click(await screen.findByLabelText(SWITCH));
    const told = await screen.findByText(
      'Esa decisión es del máster: solo quien dirige la mesa puede cambiar sus ajustes.',
    );
    expect(told.getAttribute('role')).toBe('alert');
    expect((screen.getByLabelText(SWITCH) as HTMLInputElement).checked).toBe(false);
    expect(screen.queryByRole('checkbox', { name: /Dado físico/ })).toBeNull();
  });

  test('while the switch is being saved, more clicks are ignored and it is marked as busy', async () => {
    const { auth, campaigns, dice } = await table();
    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    const setPhysicalDice = vi.fn(async (id: string, allowed: boolean) => {
      await held;
      return campaigns.setPhysicalDice(id, allowed);
    });
    renderApp('/bedian/mesa', { auth, campaigns: { ...campaigns, setPhysicalDice }, dice });
    const box = (await screen.findByLabelText(SWITCH)) as HTMLInputElement;
    fireEvent.click(box);
    await waitFor(() => expect(box.getAttribute('aria-disabled')).toBe('true'));
    fireEvent.click(box);
    expect(setPhysicalDice).toHaveBeenCalledTimes(1);
    release();
    await waitFor(() => expect(box.getAttribute('aria-disabled')).toBeNull());
    expect((screen.getByLabelText(SWITCH) as HTMLInputElement).checked).toBe(true);
  });

  test('a good save clears the old complaint', async () => {
    const { auth, campaigns, dice } = await table();
    let calls = 0;
    const flaky: CampaignAccess = {
      ...campaigns,
      setPhysicalDice: async (id, allowed) =>
        ++calls === 1 ? { ok: false, error: 'network' } : campaigns.setPhysicalDice(id, allowed),
    };
    renderApp('/bedian/mesa', { auth, campaigns: flaky, dice });
    fireEvent.click(await screen.findByLabelText(SWITCH));
    await screen.findByText(/Los cuervos mensajeros/);
    fireEvent.click(screen.getByLabelText(SWITCH));
    await waitFor(() => expect(screen.queryByText(/Los cuervos mensajeros/)).toBeNull());
    expect((screen.getByLabelText(SWITCH) as HTMLInputElement).checked).toBe(true);
  });

  test('settings that cannot be read are told, and real dice stay away', async () => {
    const { auth, campaigns, dice } = await table();
    const unreadable: CampaignAccess = {
      ...campaigns,
      getSettings: async () => ({ ok: false, error: 'network' }),
    };
    renderApp('/bedian/mesa', { auth, campaigns: unreadable, dice });
    expect((await screen.findByText(/Los cuervos mensajeros/)).getAttribute('role')).toBe('alert');
    expect(screen.queryByRole('checkbox', { name: /Dado físico/ })).toBeNull();
  });

  test('leaving the page before the settings come back changes nothing', async () => {
    const { auth, campaigns, dice } = await table();
    let answer: (value: Awaited<ReturnType<CampaignAccess['getSettings']>>) => void = () => {};
    let asked = false;
    const slow: CampaignAccess = {
      ...campaigns,
      getSettings: () =>
        new Promise((resolve) => {
          asked = true;
          answer = resolve;
        }),
    };
    const { view } = renderApp('/bedian/mesa', { auth, campaigns: slow, dice });
    await waitFor(() => expect(asked).toBe(true));
    act(() => view.unmount());
    answer({ ok: false, error: 'network' });
    await Promise.resolve();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('the role at the table', () => {
  test('the gm gets a link to the settings of the table and the physical dice switch', async () => {
    const { auth, campaigns } = await seat();
    renderApp('/bedian/mesa', { auth, campaigns });
    const link = await screen.findByRole('link', { name: 'Ajustes de la mesa' });
    expect(link.getAttribute('href')).toBe('/bedian/mesa/ajustes');
    expect(screen.getByLabelText('Permitir dados físicos en esta mesa')).toBeTruthy();
    expect(screen.queryByText(/En esta mesa/)).toBeNull();
  });

  test('a player gets neither the link nor the switch, only whether physical dice count', async () => {
    const { auth, campaignStore, id } = await seat();
    const player = campaignStore.as('user-pau@example.com');
    campaignStore.addPlayer(id, 'user-pau@example.com');
    const campaigns: CampaignAccess = {
      ...player,
      ensureSandbox: async () => ({
        ok: true,
        value: { id, title: 'Mesa', profileId: 'srd-5.2', kind: 'sandbox', createdAt: '' },
      }),
    };
    renderApp('/bedian/mesa', { auth, campaigns });
    await screen.findByRole('heading', { level: 2, name: 'Bandeja de dados' });
    await waitFor(() => expect(campaignStore.calls).toContain('getSettings:user-pau@example.com'));
    expect(screen.queryByRole('link', { name: 'Ajustes de la mesa' })).toBeNull();
    expect(screen.queryByLabelText('Permitir dados físicos en esta mesa')).toBeNull();
    expect(screen.getByText('En esta mesa solo cuentan los dados del servidor.')).toBeTruthy();
    expect(document.querySelector('.chat-rolling')?.getAttribute('data-shown')).toBe('false');
  });

  test('a player at a table that takes physical dice is told so', async () => {
    const { auth, campaigns: gmSide, campaignStore, id } = await seat();
    await gmSide.setPhysicalDice(id, true);
    campaignStore.addPlayer(id, 'user-pau@example.com');
    const campaigns: CampaignAccess = {
      ...campaignStore.as('user-pau@example.com'),
      ensureSandbox: async () => ({
        ok: true,
        value: { id, title: 'Mesa', profileId: 'srd-5.2', kind: 'sandbox', createdAt: '' },
      }),
    };
    renderApp('/bedian/mesa', { auth, campaigns });
    expect(await screen.findByText('En esta mesa se aceptan dados físicos.')).toBeTruthy();
    expect(screen.queryByLabelText('Permitir dados físicos en esta mesa')).toBeNull();
  });

  test('while the role is unknown, or if it cannot be read, nobody is taken for the gm', async () => {
    const { auth, campaigns } = await seat();
    renderApp('/bedian/mesa', {
      auth,
      campaigns: { ...campaigns, getSettings: async () => ({ ok: false, error: 'network' }) },
    });
    await screen.findByText(/Los cuervos mensajeros/);
    expect(screen.queryByRole('link', { name: 'Ajustes de la mesa' })).toBeNull();
    expect(screen.queryByText(/En esta mesa/)).toBeNull();
  });
});

describe('the copilot at the table', () => {
  const copilotTable = async () => {
    const seated = await seat();
    await seated.campaigns.setTableSettings(seated.id, {
      playMode: 'normal',
      gmMode: 'copiloto',
      lines: [],
      veils: [],
      romance: false,
      distanceUnit: 'm',
      replyLength: 'breve',
      barColors: DEFAULT_BAR_COLORS,
    });
    return seated;
  };

  test('the gm of a table with a copilot gets the panel of proposals', async () => {
    const { auth, campaigns } = await copilotTable();
    renderApp('/bedian/mesa', { auth, campaigns });
    expect(await screen.findByRole('heading', { name: 'Propuestas del copiloto' })).toBeTruthy();
  });

  test('the copilot is a tab beside the chat on a wide screen', async () => {
    const { auth, campaigns } = await copilotTable();
    renderApp('/bedian/mesa', { auth, campaigns });
    await screen.findByRole('heading', { name: 'Propuestas del copiloto' });
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Chat', 'Copiloto']);
  });

  test('the gm of a table run by the AI does not', async () => {
    const { auth, campaigns } = await seat();
    renderApp('/bedian/mesa', { auth, campaigns });
    await screen.findByRole('link', { name: 'Ajustes de la mesa' });
    expect(screen.queryByRole('heading', { name: 'Propuestas del copiloto' })).toBeNull();
  });

  test('a player of a table with a copilot does not get the panel', async () => {
    const { auth, campaignStore, campaigns: gmSide, id } = await copilotTable();
    campaignStore.addPlayer(id, 'user-pau@example.com');
    const campaigns: CampaignAccess = {
      ...campaignStore.as('user-pau@example.com'),
      ensureSandbox: gmSide.ensureSandbox,
    };
    renderApp('/bedian/mesa', { auth, campaigns });
    await screen.findByRole('heading', { level: 2, name: 'Bandeja de dados' });
    await waitFor(() => expect(campaignStore.calls).toContain('getSettings:user-pau@example.com'));
    expect(screen.queryByRole('heading', { name: 'Propuestas del copiloto' })).toBeNull();
  });
});

describe('the log of the table', () => {
  const REQUEST = {
    spec: '1d6',
    purpose: '',
    requestKey: 'b0000000-0000-4000-8000-0000000000a1',
  };
  const asPlayer = async () => {
    const fixture = await seat();
    fixture.campaignStore.addPlayer(fixture.id, 'user-pau@example.com');
    fixture.diceStore.rolls.addMember(fixture.id, USER, 'player');
    const campaigns: CampaignAccess = {
      ...fixture.campaignStore.as('user-pau@example.com'),
      ensureSandbox: async () => ({
        ok: true,
        value: {
          id: fixture.id,
          title: 'Mesa',
          profileId: 'srd-5.2',
          kind: 'sandbox',
          createdAt: '',
        },
      }),
    };
    return { ...fixture, campaigns };
  };
  const refresh = () =>
    act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

  test('shows the rolls others made, by their name or as someone of the table', async () => {
    reduceMotion();
    const { auth, campaigns, dice, diceStore, id } = await seat();
    diceStore.rolls.addMember(id, 'pau', 'player');
    await diceStore.as('pau').roll({ campaignId: id, ...REQUEST, visibility: 'public' });
    renderApp('/bedian/mesa', { auth, campaigns, dice });
    const log = await screen.findByRole('log', { name: 'Tiradas' });
    await waitFor(() => expect(log.querySelectorAll('.roll-card')).toHaveLength(1));
    expect(within(log).getByText('Alguien de la mesa')).toBeTruthy();
    expect(log.querySelector('.roll-card-total')?.textContent).toBe('Total: 2');
  });

  test('shows a roll as soon as the table says there is one, without the next refresh', async () => {
    reduceMotion();
    const events = createFakeTableEvents();
    const { auth, campaigns, dice, diceStore, id } = await seat();
    diceStore.rolls.addMember(id, 'pau', 'player');
    renderApp('/bedian/mesa', { auth, campaigns, dice, tableEvents: events });
    const log = await screen.findByRole('log', { name: 'Tiradas' });
    expect(log.querySelectorAll('.roll-card')).toHaveLength(0);
    await diceStore.as('pau').roll({ campaignId: id, ...REQUEST, visibility: 'public' });
    act(() => events.emit(id, { kind: 'rolls' }));
    await waitFor(() => expect(log.querySelectorAll('.roll-card')).toHaveLength(1));
  });

  test('a notice that comes while a die is in the air is read when it has landed', async () => {
    reduceMotion();
    const events = createFakeTableEvents();
    const { auth, campaigns, dice, diceStore, id } = await seat();
    diceStore.rolls.addMember(id, 'pau', 'player');
    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    const slow: DiceGateway = {
      ...dice,
      roll: async (request) => {
        await held;
        return dice.roll(request);
      },
    };
    renderApp('/bedian/mesa', { auth, campaigns, dice: slow, tableEvents: events });
    await screen.findByRole('link', { name: 'Ajustes de la mesa' });
    fireEvent.click(screen.getByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() =>
      expect(isLocked(screen.getByRole('button', { name: 'Tirar un d6' }))).toBe(true),
    );
    await diceStore.as('pau').roll({ campaignId: id, ...REQUEST, visibility: 'public' });
    act(() => events.emit(id, { kind: 'rolls' }));
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(document.querySelectorAll('.roll-card')).toHaveLength(0);
    release();
    await waitFor(() => expect(document.querySelectorAll('.roll-card').length).toBeGreaterThan(1));
  });

  test('names the roller after the seat they sit in', async () => {
    reduceMotion();
    const { auth, campaigns, dice, diceStore, id } = await seat();
    diceStore.rolls.addMember(id, 'pau', 'player');
    await diceStore.as('pau').roll({ campaignId: id, ...REQUEST, visibility: 'public' });
    const pau: Seat = {
      id: 's1',
      controller: 'player',
      position: 1,
      userId: 'pau',
      displayName: 'Pau',
      characters: [],
      isMe: false,
    };
    const seats: CampaignSeats = {
      ...createFakeSeatStore({
        campaigns: createFakeCampaignStore(),
        characters: createFakeCharacterStore(),
      }).as('ana'),
      list: async () => ({ ok: true, value: [pau] }),
    };
    renderApp('/bedian/mesa', { auth, campaigns, dice, seats });
    const log = await screen.findByRole('log', { name: 'Tiradas' });
    expect(await within(log).findByText('Pau')).toBeTruthy();
  });

  test('a player sees the gm roll sealed with no result, and the result once the gm reveals it', async () => {
    reduceMotion();
    const { auth, campaigns, diceStore, id } = await asPlayer();
    diceStore.rolls.addMember(id, 'gina', 'gm');
    const sealed = await diceStore
      .as('gina')
      .roll({ campaignId: id, ...REQUEST, visibility: 'gm' });
    renderApp('/bedian/mesa', { auth, campaigns, dice: diceStore.as(USER) });
    const log = await screen.findByRole('log', { name: 'Tiradas' });
    await waitFor(() => expect(log.querySelector('.roll-card-sealed')).not.toBeNull());
    expect(log.querySelector('.roll-card-total')).toBeNull();
    expect(screen.queryByRole('button', { name: /Revelar/ })).toBeNull();
    if (!sealed.ok) throw new Error('no roll');
    await diceStore.as('gina').reveal(sealed.value.id);
    await refresh();
    await waitFor(() =>
      expect(log.querySelector('.roll-card-total')?.textContent).toBe('Total: 2'),
    );
    expect(log.querySelector('.roll-card-sealed')).toBeNull();
    expect(log.querySelectorAll('.roll-card')).toHaveLength(1);
  });

  test('a gm reads the sealed rolls of another gm, and may reveal them', async () => {
    reduceMotion();
    const { auth, campaigns, dice, diceStore, id } = await seat();
    diceStore.rolls.addMember(id, 'gina', 'gm');
    await diceStore.as('gina').roll({ campaignId: id, ...REQUEST, visibility: 'gm' });
    renderApp('/bedian/mesa', { auth, campaigns, dice });
    const log = await screen.findByRole('log', { name: 'Tiradas' });
    await waitFor(() =>
      expect(log.querySelector('.roll-card-total')?.textContent).toBe('Total: 2'),
    );
    expect(within(log).getByText('Oculta')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Revelar/ })).toBeTruthy();
  });

  test('a gm who cannot read the secret of a roll keeps its sealed card', async () => {
    reduceMotion();
    const { auth, campaigns, dice, diceStore, id } = await seat();
    diceStore.rolls.addMember(id, 'gina', 'gm');
    await diceStore.as('gina').roll({ campaignId: id, ...REQUEST, visibility: 'gm' });
    renderApp('/bedian/mesa', {
      auth,
      campaigns,
      dice: { ...dice, readSecret: async () => ({ ok: true, value: null }) },
    });
    const log = await screen.findByRole('log', { name: 'Tiradas' });
    await waitFor(() => expect(log.querySelector('.roll-card-sealed')).not.toBeNull());
    expect(log.querySelector('.roll-card-total')).toBeNull();
  });

  test('nobody sees the roll someone else made for themselves', async () => {
    reduceMotion();
    const { auth, campaigns, dice, diceStore, id } = await seat();
    diceStore.rolls.addMember(id, 'pau', 'player');
    await diceStore.as('pau').roll({ campaignId: id, ...REQUEST, visibility: 'self' });
    renderApp('/bedian/mesa', { auth, campaigns, dice });
    await screen.findByRole('log', { name: 'Tiradas' });
    await waitFor(() => expect(diceStore.rolls.rows).toHaveLength(1));
    await refresh();
    expect(document.querySelectorAll('.roll-card')).toHaveLength(0);
  });

  test('a list that cannot be read leaves the log as it was', async () => {
    reduceMotion();
    let asked = 0;
    const { auth, campaigns, dice, diceStore, id } = await seat();
    await diceStore.as(USER).roll({ campaignId: id, ...REQUEST, visibility: 'public' });
    renderApp('/bedian/mesa', {
      auth,
      campaigns,
      dice: {
        ...dice,
        listTable: async () => {
          asked += 1;
          return { ok: false, error: 'network' };
        },
      },
    });
    await screen.findByRole('log', { name: 'Tiradas' });
    await refresh();
    await waitFor(() => expect(asked).toBeGreaterThan(0));
    expect(document.querySelectorAll('.roll-card')).toHaveLength(0);
  });

  test('does not list while a die is in the air, nor keep a list that was asked for before', async () => {
    reduceMotion();
    const { auth, campaigns, dice, diceStore, id } = await seat();
    const real = diceStore.as(USER);
    let releaseRoll: () => void = () => {};
    const heldRoll = new Promise<void>((resolve) => (releaseRoll = resolve));
    let releaseList: () => void = () => {};
    const heldList = new Promise<void>((resolve) => (releaseList = resolve));
    let asked = 0;
    const slow: DiceGateway = {
      ...dice,
      roll: async (request) => {
        await heldRoll;
        return real.roll(request);
      },
      listTable: async (campaign) => {
        asked += 1;
        const listed = await real.listTable(campaign);
        if (asked === 3) await heldList;
        return listed;
      },
    };
    renderApp('/bedian/mesa', { auth, campaigns, dice: slow });
    await screen.findByRole('link', { name: 'Ajustes de la mesa' });
    await waitFor(() => expect(asked).toBe(2));
    await diceStore.as(USER).roll({ campaignId: id, ...REQUEST, visibility: 'public' });
    document.dispatchEvent(new Event('visibilitychange'));
    await waitFor(() => expect(asked).toBe(3));
    fireEvent.click(screen.getByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() =>
      expect(isLocked(screen.getByRole('button', { name: 'Tirar un d6' }))).toBe(true),
    );
    releaseList();
    await refresh();
    expect(asked).toBe(3);
    expect(document.querySelectorAll('.roll-card')).toHaveLength(0);
    releaseRoll();
  });

  test('a list thrown away because a die went up is asked for again once it lands', async () => {
    reduceMotion();
    const { auth, campaigns, dice, diceStore } = await seat();
    const real = diceStore.as(USER);
    let releaseList: () => void = () => {};
    const heldList = new Promise<void>((resolve) => (releaseList = resolve));
    let asked = 0;
    const slow: DiceGateway = {
      ...dice,
      listTable: async (campaign) => {
        asked += 1;
        const listed = await real.listTable(campaign);
        if (asked === 3) await heldList;
        return listed;
      },
    };
    renderApp('/bedian/mesa', { auth, campaigns, dice: slow });
    await screen.findByRole('link', { name: 'Ajustes de la mesa' });
    await waitFor(() => expect(asked).toBe(2));
    document.dispatchEvent(new Event('visibilitychange'));
    await waitFor(() => expect(asked).toBe(3));
    fireEvent.click(screen.getByRole('button', { name: 'Tirar un d6' }));
    releaseList();
    await waitFor(() => expect(asked).toBe(4));
  });
});

describe('the chat', () => {
  test('is at the table, and what the person writes shows with their own name', async () => {
    const { auth, campaigns, id } = await seat();
    const log = createFakeGameLog();
    log.seat(id, USER, 'gm');
    renderApp('/bedian/mesa', { auth, campaigns, gameLog: log.as(USER) });
    expect(await screen.findByRole('heading', { name: 'Conversación de la mesa' })).toBeTruthy();
    fireEvent.input(screen.getByLabelText('Tu mensaje'), { target: { value: 'Abro la puerta' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    await waitFor(() =>
      expect(screen.getByRole('log', { name: 'Mensajes de la mesa' }).textContent).toMatch(
        /Abro la puerta/,
      ),
    );
    expect(log.store.rows[0]).toMatchObject({ actor_user_id: USER, visibility: 'all' });
  });

  test('names a person it does not know as someone at the table, and the master as such', async () => {
    const { auth, campaigns, id } = await seat();
    const log = createFakeGameLog();
    log.seat(id, USER, 'gm');
    await log.store.append({
      campaignId: id,
      actor: { kind: 'person', userId: 'someone-else' },
      kind: 'message',
      body: { style: 'speech', text: 'Buenas' },
      visibility: 'all',
      audienceUserId: null,
      requestKey: null,
    });
    renderApp('/bedian/mesa', { auth, campaigns, gameLog: log.as(USER) });
    expect(await screen.findByText(/Alguien de la mesa:/)).toBeTruthy();
  });

  test('names a person by the seat they hold at the table', async () => {
    const { auth, campaigns, id } = await seat();
    const log = createFakeGameLog();
    log.seat(id, USER, 'gm');
    await log.store.append({
      campaignId: id,
      actor: { kind: 'person', userId: 'eva-id' },
      kind: 'message',
      body: { style: 'speech', text: 'Buenas' },
      visibility: 'all',
      audienceUserId: null,
      requestKey: null,
    });
    const seats = {
      list: async () => ({
        ok: true,
        value: [
          {
            id: 's9',
            controller: 'player',
            position: 1,
            userId: 'eva-id',
            displayName: 'Eva',
            characters: [],
            isMe: false,
          },
        ],
      }),
    } as unknown as CampaignSeats;
    renderApp('/bedian/mesa', { auth, campaigns, seats, gameLog: log.as(USER) });
    expect(await screen.findByText(/Eva:/)).toBeTruthy();
  });

  test('names a companion by the character cast in its seat, or as a companion if it has none', async () => {
    const { auth, campaigns, id } = await seat();
    const log = createFakeGameLog();
    log.seat(id, USER, 'gm');
    for (const seatId of ['s1', 's2']) {
      await log.store.append({
        campaignId: id,
        actor: { kind: 'companion', seatId },
        kind: 'message',
        body: { style: 'action', text: `Avanza ${seatId}` },
        visibility: 'all',
        audienceUserId: null,
        requestKey: null,
      });
    }
    const companion: Seat = {
      id: 's1',
      controller: 'ai',
      position: 2,
      userId: null,
      displayName: null,
      characters: [{ id: 'c1', name: 'Bruni', principal: true }],
      isMe: false,
    };
    const seats = {
      list: async () => ({ ok: true, value: [companion] }),
    } as unknown as CampaignSeats;
    renderApp('/bedian/mesa', { auth, campaigns, seats, gameLog: log.as(USER) });
    const line = async (text: RegExp) => (await screen.findByText(text)).closest('li')?.textContent;
    expect(await line(/Avanza s1/)).toMatch(/Bruni Avanza s1/);
    expect(await line(/Avanza s2/)).toMatch(/Un compañero Avanza s2/);
  });
});

describe('a table the person is no longer at', () => {
  const refusing = (error: 'forbidden' | 'unknown'): CampaignSeats =>
    ({ list: async () => ({ ok: false, error }) }) as unknown as CampaignSeats;

  test('says so, instead of showing the table, and points at the list', async () => {
    const { auth, campaigns } = await seat();
    renderApp('/bedian/mesa', { auth, campaigns, seats: refusing('forbidden') });
    const alert = (await screen.findByText(/Ya no te sientas a esta mesa/)).closest(
      '[role="alert"]',
    ) as HTMLElement;
    expect(alert.textContent).toContain('Ya no te sientas a esta mesa');
    expect(alert.textContent).toContain('necesitarás una invitación nueva');
    expect(
      within(alert).getByRole('link', { name: 'Volver a tus campañas' }).getAttribute('href'),
    ).toBe('/bedian/campanas');
    expect(screen.queryByRole('heading', { level: 2, name: 'Conversación de la mesa' })).toBeNull();
  });

  test('another failure to read the seats keeps the table', async () => {
    const { auth, campaigns } = await seat();
    renderApp('/bedian/mesa', { auth, campaigns, seats: refusing('unknown') });
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Conversación de la mesa' }),
    ).toBeTruthy();
    expect(screen.queryByText(/Ya no te sientas a esta mesa/)).toBeNull();
  });
});

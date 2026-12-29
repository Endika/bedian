import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { CampaignAccess } from '../../../src/application/campaign/CampaignAccess';
import type { CampaignSeats, Seat } from '../../../src/application/campaign/CampaignSeats';
import type { DiceGateway } from '../../../src/application/dice/DiceGateway';
import { DEFAULT_BAR_COLORS } from '../../../src/domain/campaign/barColors';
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

  test('is on a banner above the chat, which takes nothing more while the AI answers', async () => {
    const { auth, campaigns } = await seat();
    const turn = createFakeTurn(turnState({ phase: 'gm', gmStep: 'ai', openedBy: 'other' }));
    renderApp('/bedian/mesa', { auth, campaigns, turn });
    expect(await screen.findByText('El máster está pensando…')).toBeTruthy();
    expect(screen.getByPlaceholderText('Espera un momento…')).toHaveProperty('readOnly', true);
    expect(screen.queryByText(NOTE)).toBeNull();
  });

  test('asks the players what they do when it is their turn, and the chat has no note', async () => {
    const { auth, campaigns } = await seat();
    renderApp('/bedian/mesa', { auth, campaigns });
    const said = await screen.findAllByText('Os toca: ¿qué hacéis?');
    expect(said.map(({ className }) => className)).toContain('chat-turn');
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
    // The chat beside it says whose turn it is.
    expect(stage.children[0]?.className).toBe('visually-hidden');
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

  test('the chat spreads over the map to read, with the map out of reach, until told or Escape', async () => {
    const { auth, campaigns } = await seat();
    renderApp('/bedian/mesa', { auth, campaigns });
    await screen.findByRole('heading', { level: 2, name: 'Bandeja de dados' });
    const stage = document.querySelector('.table-stage') as HTMLElement;
    const board = document.getElementById('table-panel-board') as HTMLElement;
    const spread = () => [stage.dataset.reading, board.hasAttribute('inert')];
    expect(spread()).toStrictEqual(['false', false]);
    fireEvent.click(screen.getByRole('button', { name: 'Leer' }));
    expect(spread()).toStrictEqual(['true', true]);
    fireEvent.click(screen.getByRole('button', { name: 'Volver al mapa' }));
    expect(spread()).toStrictEqual(['false', false]);
    fireEvent.click(screen.getByRole('button', { name: 'Leer' }));
    fireEvent.keyDown(document.body, { key: 'a' });
    expect(spread()).toStrictEqual(['true', true]);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(spread()).toStrictEqual(['false', false]);
  });

  test('narrow, there is no spreading the chat', async () => {
    narrowScreen();
    const { auth, campaigns } = await seat();
    renderApp('/bedian/mesa', { auth, campaigns });
    await screen.findByRole('heading', { level: 2, name: 'Bandeja de dados' });
    expect(screen.queryByRole('button', { name: 'Leer' })).toBeNull();
  });

  test('narrow, the board is over the chat, and the handle gives the room to one or the other', async () => {
    narrowScreen();
    const { auth, campaigns } = await seat();
    renderApp('/bedian/mesa', { auth, campaigns });
    await screen.findByRole('heading', { level: 2, name: 'Bandeja de dados' });
    expect(screen.queryAllByRole('tab')).toEqual([]);
    expect(shownPanels()).toEqual(['table-panel-board', 'table-panel-chat']);
    fireEvent.input(screen.getByLabelText('Tu mensaje'), { target: { value: 'Borrador' } });
    fireEvent.click(screen.getByRole('button', { name: 'Agrandar el chat' }));
    expect(shownPanels()).toEqual(['table-panel-chat']);
    fireEvent.click(screen.getByRole('button', { name: 'Agrandar el mapa' }));
    expect(shownPanels()).toEqual(['table-panel-board']);
    fireEvent.click(screen.getByRole('button', { name: 'Ver el mapa y el chat' }));
    expect(shownPanels()).toEqual(['table-panel-board', 'table-panel-chat']);
    expect((screen.getByLabelText('Tu mensaje') as HTMLTextAreaElement).value).toBe('Borrador');
  });

  test('narrow, the handle can be dragged, which is not a tap too', async () => {
    narrowScreen();
    const { auth, campaigns } = await seat();
    renderApp('/bedian/mesa', { auth, campaigns });
    await screen.findByRole('heading', { level: 2, name: 'Bandeja de dados' });
    vi.spyOn(HTMLElement.prototype, 'setPointerCapture').mockImplementation(() => {});
    const drag = (to: number) => {
      const handle = document.querySelector('.table-split') as HTMLElement;
      fireEvent.pointerDown(handle, { clientY: 300 });
      fireEvent.pointerUp(handle, { clientY: to });
      fireEvent.click(handle);
    };
    drag(200);
    expect(shownPanels()).toEqual(['table-panel-chat']);
    drag(400);
    expect(shownPanels()).toEqual(['table-panel-board', 'table-panel-chat']);
    drag(400);
    expect(shownPanels()).toEqual(['table-panel-board']);
    drag(305);
    expect(shownPanels()).toEqual(['table-panel-board', 'table-panel-chat']);
  });

  test('with room side by side there is no handle', async () => {
    const { auth, campaigns } = await seat();
    renderApp('/bedian/mesa', { auth, campaigns });
    await screen.findByRole('heading', { level: 2, name: 'Bandeja de dados' });
    expect(document.querySelector('.table-split')).toBeNull();
  });

  test('narrow, lines that come to the chat while it is out of sight are counted on the handle until it is seen', async () => {
    narrowScreen();
    const events = createFakeTableEvents();
    const { auth, campaigns, id } = await seat();
    const log = createFakeGameLog();
    log.seat(id, USER, 'gm');
    renderApp('/bedian/mesa', { auth, campaigns, gameLog: log.as(USER), tableEvents: events });
    await screen.findByRole('heading', { level: 2, name: 'Bandeja de dados' });
    await waitFor(() => expect(events.watching(id)).toBeGreaterThan(0));
    fireEvent.click(screen.getByRole('button', { name: 'Agrandar el chat' }));
    fireEvent.click(screen.getByRole('button', { name: 'Agrandar el mapa' }));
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
    const handle = await screen.findByRole('button', { name: 'Ver el mapa y el chat, 1 sin leer' });
    expect(handle.textContent).toBe('1');
    fireEvent.click(handle);
    fireEvent.click(await screen.findByRole('button', { name: 'Agrandar el chat' }));
    fireEvent.click(screen.getByRole('button', { name: 'Agrandar el mapa' }));
    expect(screen.getByRole('button', { name: 'Ver el mapa y el chat' }).textContent).toBe('');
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

  test.each([['too_many', /La estantería de campañas está llena/]] as const)(
    'a failure (%s) is told in an alert and shows no tray',
    async (error, message) => {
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
    },
  );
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

  test('the gm of a table run by the AI does not', async () => {
    const { auth, campaigns } = await seat();
    renderApp('/bedian/mesa', { auth, campaigns });
    await screen.findByRole('link', { name: 'Ajustes de la mesa' });
    expect(screen.queryByRole('heading', { name: 'Propuestas del copiloto' })).toBeNull();
  });

  test('narrow, a tab opened while the board has all the room brings the panel back', async () => {
    narrowScreen();
    const { auth, campaigns } = await copilotTable();
    renderApp('/bedian/mesa', { auth, campaigns });
    fireEvent.click(await screen.findByRole('tab', { name: 'Copiloto' }));
    expect(shownPanels()).toEqual(['table-panel-board', 'table-panel-copilot']);
    fireEvent.click(screen.getByRole('button', { name: 'Agrandar el chat' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Chat' }));
    expect(shownPanels()).toEqual(['table-panel-chat']);
    fireEvent.click(screen.getByRole('button', { name: 'Agrandar el mapa' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Copiloto' }));
    expect(shownPanels()).toEqual(['table-panel-board', 'table-panel-copilot']);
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
});

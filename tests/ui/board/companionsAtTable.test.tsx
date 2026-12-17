import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type {
  CompanionTurnRequest,
  GmResult,
  GmTurnAnswer,
} from '../../../src/application/ai/GmGateway';
import type { Seat } from '../../../src/application/campaign/CampaignSeats';
import { autoCompanionsKey } from '../../../src/application/campaign/companionTable/autoCompanions';
import type { Services } from '../../../src/application/services';
import { DEFAULT_TABLE_SETTINGS } from '../../../src/domain/campaign/tableSettings';
import { CompanionsAtTable } from '../../../src/ui/board/CompanionsAtTable';
import { NOTICE_MS } from '../../../src/ui/board/useCompanionTurns';
import { ServicesProvider } from '../../../src/ui/services/ServicesProvider';
import { createFakeDiceStore } from '../../fakes/fakeDice';
import { createFakeGm } from '../../fakes/fakeGm';
import { createFakeTableEvents } from '../../fakes/fakeTableEvents';
import { recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';
import { type TableWorld, tableWorld, USER } from './tableWorld';

const A = 'b0000000-0000-4000-8000-00000000000a';
const ADA = 'c0000000-0000-4000-8000-0000000000a1';
const MINE_CHARACTER = 'c0000000-0000-4000-8000-0000000000c1';
const B = 'b0000000-0000-4000-8000-00000000000b';
const BRUNO = 'c0000000-0000-4000-8000-0000000000b1';

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} })),
  );
  vi.spyOn(HTMLElement.prototype, 'setPointerCapture').mockImplementation(() => {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () => recordingContext() as never,
  );
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(800);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(600);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const seat = (
  position: number,
  characterId: string | null,
  characterName: string | null,
): Seat => ({
  id: `seat-${position}`,
  controller: 'ai',
  position,
  userId: null,
  displayName: null,
  characters:
    characterId === null ? [] : [{ id: characterId, name: characterName ?? '', principal: true }],
  isMe: false,
});

const say = (text: string): GmResult<GmTurnAnswer> => ({
  ok: true,
  value: {
    actor: 'ia',
    steps: 1,
    stop: 'done',
    blocks: [{ kind: 'narration', text }],
    refused: false,
    spoke: [],
    tools: [],
  },
});

async function table(
  options: {
    role?: 'gm' | 'player';
    seats?: readonly Seat[];
    gm?: ReturnType<typeof createFakeGm>;
    gmMode?: 'ia' | 'copiloto' | 'humano';
    diceStore?: ReturnType<typeof createFakeDiceStore>;
    boards?: { id: string; name: string }[];
  } = {},
) {
  const world = await tableWorld(
    options.role ?? 'gm',
    options.boards ?? [{ id: A, name: 'La cripta' }],
    MINE_CHARACTER,
  );
  const seats = options.seats ?? [seat(1, ADA, 'Ada'), seat(2, BRUNO, 'Bruno')];
  const gm = options.gm ?? createFakeGm();
  const diceStore = options.diceStore ?? createFakeDiceStore();
  diceStore.rolls.addMember(world.campaignId, USER, options.role ?? 'gm');
  const campaigns = world.campaignStore.as(USER);
  if (options.gmMode) {
    await campaigns.setTableSettings(world.campaignId, {
      ...DEFAULT_TABLE_SETTINGS,
      gmMode: options.gmMode,
    });
  }
  renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
    auth: world.auth,
    campaigns,
    board: world.gateway,
    dice: diceStore.as(USER),
    seats: { ...world.seats, list: async () => ({ ok: true, value: seats }) },
    gm,
  });
  await screen.findByRole('application');
  return { world, gm };
}

const panel = () => screen.getByRole('region', { name: 'Compañeros IA' });
const play = (name: string) => screen.getByRole('button', { name: `Que actúe ${name}` });
const log = () => screen.getByRole('log', { name: 'Crónica de los compañeros' });
const roll = () => fireEvent.click(screen.getByRole('button', { name: 'Tirar un d6' }));
const rolled = () => waitFor(() => expect(document.querySelector('.roll-card-total')).toBeTruthy());
const auto = () => screen.getByRole('checkbox', { name: 'Los compañeros actúan solos' });

/** A gm that answers each companion turn when the test says so. */
function slowGm() {
  const gm = createFakeGm();
  const waiting: ((result: GmResult<GmTurnAnswer>) => void)[] = [];
  const requests: CompanionTurnRequest[] = [];
  gm.takeCompanionTurn = (request) =>
    new Promise((resolve) => {
      requests.push(request);
      waiting.push(resolve);
    });
  return {
    gm,
    requests,
    answer: (index: number, result: GmResult<GmTurnAnswer>) => waiting[index]?.(result),
  };
}

describe('who is shown', () => {
  test('the game master of a table the AI runs sees its companions, with the automatic play on', async () => {
    await table();
    await screen.findByRole('button', { name: 'Que actúe Ada' });
    expect(within(panel()).getByText('Bruno')).toBeTruthy();
    expect((auto() as HTMLInputElement).checked).toBe(true);
    expect(
      within(panel()).getByText(/cada compañero juega el suyo, una vez y por orden/),
    ).toBeTruthy();
  });

  test('a copilot table has them too', async () => {
    await table({ gmMode: 'copiloto' });
    expect(await screen.findByRole('button', { name: 'Que actúe Ada' })).toBeTruthy();
  });

  test('a table run by a person has no companions panel', async () => {
    await table({ gmMode: 'humano' });
    await screen.findByRole('heading', { level: 2, name: 'La cripta' });
    expect(screen.queryByRole('region', { name: 'Compañeros IA' })).toBeNull();
  });

  test('a player does not see it', async () => {
    await table({ role: 'player' });
    await screen.findByRole('application');
    expect(screen.queryByRole('region', { name: 'Compañeros IA' })).toBeNull();
  });

  test('without companions it says where to ask for them', async () => {
    await table({ seats: [seat(1, null, null)] });
    const link = await screen.findByRole('link', { name: 'Pídelos desde la campaña' });
    expect(link.getAttribute('href')).toMatch(/^\/bedian\/campanas\/[^/]+$/);
    expect(screen.queryByRole('button', { name: /Que actúe/ })).toBeNull();
  });

  test('works with the automatic play off', async () => {
    localStorage.setItem(autoCompanionsKey('x'), 'off');
    const gm = createFakeGm();
    await table({ gm });
    fireEvent.click(await screen.findByRole('button', { name: 'Que actúe Bruno' }));
    await waitFor(() => expect(gm.companionRequests).toHaveLength(1));
    expect(gm.companionRequests[0]?.companionId).toBe(BRUNO);
  });

  test('a speech is shown with the name of who says it', async () => {
    const speech: GmResult<GmTurnAnswer> = {
      ok: true,
      value: {
        actor: 'ia',
        steps: 1,
        stop: 'done',
        blocks: [{ kind: 'speech', speakerId: 't', text: 'Odio los barcos.' }],
        refused: false,
        spoke: [],
        tools: [],
      },
    };
    await table({ gm: createFakeGm([], [speech]) });
    fireEvent.click(await screen.findByRole('button', { name: 'Que actúe Ada' }));
    await waitFor(() => expect(within(log()).getByText('Ada:')).toBeTruthy());
    expect(log().textContent).toContain('«Odio los barcos.»');
  });

  test('says when it is thinking and locks the buttons meanwhile', async () => {
    const { gm, requests, answer } = slowGm();
    await table({ gm });
    fireEvent.click(await screen.findByRole('button', { name: 'Que actúe Ada' }));
    expect(await screen.findByText('Ada está pensando su turno…')).toBeTruthy();
    expect(play('Bruno').getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(play('Bruno'));
    expect(requests).toHaveLength(1);
    answer(0, say('Listo.'));
    await waitFor(() => expect(within(log()).getByText('Listo.')).toBeTruthy());
    expect(play('Bruno').getAttribute('aria-disabled')).toBeNull();
    expect(screen.queryByText('Ada está pensando su turno…')).toBeNull();
  });

  test('a failure is told, with its reason, and nothing else is asked', async () => {
    const gm = createFakeGm([], [{ ok: false, error: 'out_of_budget' }]);
    await table({ gm });
    fireEvent.click(await screen.findByRole('button', { name: 'Que actúe Ada' }));
    const alert = await screen.findByText(/Ada no ha podido jugar\./);
    expect(alert.getAttribute('role')).toBe('alert');
    expect(alert.textContent).toContain('ya se ha gastado lo previsto para la IA');
    expect(gm.companionRequests).toHaveLength(1);
  });

  test('a companion with no token on the board is asked to be placed, by name', async () => {
    const gm = createFakeGm([], [{ ok: false, error: 'not_found' }]);
    await table({ gm });
    fireEvent.click(await screen.findByRole('button', { name: 'Que actúe Ada' }));
    expect(
      await screen.findByText(
        'Ada no ha podido jugar. Coloca a Ada en el tablero para que pueda actuar.',
      ),
    ).toBeTruthy();
  });

  test('a turn that told nothing says so', async () => {
    const quiet: GmResult<GmTurnAnswer> = {
      ok: true,
      value: {
        actor: 'ia',
        steps: 1,
        stop: 'done',
        blocks: [],
        refused: false,
        spoke: [],
        tools: [],
      },
    };
    await table({ gm: createFakeGm([], [quiet]) });
    fireEvent.click(await screen.findByRole('button', { name: 'Que actúe Ada' }));
    expect(await screen.findByText('Ada no dice nada en este turno.')).toBeTruthy();
  });
});

const refusedAnswer: GmResult<GmTurnAnswer> = {
  ok: true,
  value: {
    actor: 'ia',
    steps: 2,
    stop: 'done',
    blocks: [],
    refused: true,
    spoke: [],
    tools: [],
  },
};

const status = () => within(panel()).getByRole('status');
const toggle = () => within(panel()).getByRole('button', { name: /^Compañeros IA/ });
const fold = () => fireEvent.click(toggle());
const ask = async (name: string) =>
  fireEvent.click(await screen.findByRole('button', { name: `Que actúe ${name}` }));

describe('a refused answer', () => {
  test('is told as not valid, apart from a turn that chose to say nothing', async () => {
    await table({ gm: createFakeGm([], [refusedAnswer]) });
    await ask('Ada');
    expect(await within(log()).findByText('La respuesta de Ada no era válida.')).toBeTruthy();
    expect(status().textContent).toBe('La respuesta de Ada no era válida.');
    expect(screen.queryByText('Ada no dice nada en este turno.')).toBeNull();
  });
});

describe('the panel over the board', () => {
  test('points to its body only while the body is there', async () => {
    await table();
    await screen.findByRole('button', { name: 'Que actúe Ada' });
    expect(toggle().getAttribute('aria-controls')).toBe('companions-body');
    fold();
    expect(toggle().hasAttribute('aria-controls')).toBe(false);
  });

  test('lets a failed turn be dismissed', async () => {
    const gm = createFakeGm([], [{ ok: false, error: 'out_of_budget' }]);
    await table({ gm });
    await ask('Ada');
    await within(panel()).findByRole('alert');
    fireEvent.click(within(panel()).getByRole('button', { name: 'Cerrar el aviso' }));
    expect(within(panel()).queryByRole('alert')).toBeNull();
    expect(document.activeElement).toBe(toggle());
  });

  test('floats in the bar of the board, open on a wide screen, and folds', async () => {
    await table();
    await screen.findByRole('button', { name: 'Que actúe Ada' });
    expect(panel().closest('.table-board-bar')).not.toBeNull();
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    fold();
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('log', { name: 'Crónica de los compañeros' })).toBeNull();
    fold();
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('log', { name: 'Crónica de los compañeros' })).toBeTruthy();
  });

  test('starts folded on a small screen', async () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} })),
    );
    await table();
    await waitFor(() => expect(toggle().getAttribute('aria-expanded')).toBe('false'));
    expect(screen.queryByRole('button', { name: 'Que actúe Ada' })).toBeNull();
  });

  test('keeps the right click to itself, so no menu of a token opens behind it', async () => {
    await table();
    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    const stage = panel().closest('.table-board-stage') as HTMLElement;
    const seen = vi.fn();
    stage.addEventListener('contextmenu', seen);
    panel().dispatchEvent(event);
    expect(seen).not.toHaveBeenCalled();
  });

  test('has its live region from the start, empty, and hides the quiet popover', async () => {
    await table();
    await screen.findByRole('button', { name: 'Que actúe Ada' });
    fold();
    expect(status().textContent).toBe('');
    expect(panel().querySelector('.table-companions-pop')?.getAttribute('data-quiet')).toBe('true');
  });

  test('tells each companion that finishes, with the panel folded, and counts them unread', async () => {
    const { gm, answer } = slowGm();
    await table({ gm });
    await ask('Ada');
    fold();
    answer(0, say('Listo.'));
    await waitFor(() => expect(status().textContent).toBe('Ada ha terminado su turno.'));
    expect(toggle().textContent).toContain('1');
    expect(toggle().textContent).toContain('sin leer');
    expect(panel().querySelector('.table-companions-pop')?.getAttribute('data-quiet')).toBe(
      'false',
    );
    fold();
    expect(toggle().textContent).toBe('Compañeros IA');
    expect(within(log()).getByText('Listo.')).toBeTruthy();
  });

  test('counts only what came after the panel was last folded', async () => {
    const { gm, answer } = slowGm();
    await table({ gm });
    await ask('Ada');
    fold();
    answer(0, say('Uno.'));
    await waitFor(() => expect(toggle().textContent).toContain('1'));
    fold();
    fold();
    expect(toggle().textContent).toBe('Compañeros IA');
    fold();
    fireEvent.click(play('Ada'));
    fold();
    answer(1, say('Dos.'));
    await waitFor(() => expect(toggle().textContent).toContain('sin leer'));
    expect(toggle().textContent).toBe('Compañeros IA1, 1 sin leer');
  });

  test('keeps the notice of every companion of a round, so a refused one is not swallowed', async () => {
    const { gm, requests, answer } = slowGm();
    await table({ gm });
    await screen.findByRole('button', { name: 'Que actúe Ada' });
    fold();
    roll();
    await waitFor(() => expect(requests).toHaveLength(1));
    answer(0, refusedAnswer);
    await waitFor(() => expect(requests).toHaveLength(2));
    answer(1, say('Bruno afila la espada.'));
    await waitFor(() => expect(status().textContent).toContain('Bruno ha terminado su turno.'));
    expect(
      within(status())
        .getAllByText(/./)
        .map((line) => line.textContent),
    ).toStrictEqual(['La respuesta de Ada no era válida.', 'Bruno ha terminado su turno.']);
    expect(toggle().textContent).toContain('2');
  });

  test('shows a failed turn with the panel folded, and counts it', async () => {
    const gm = createFakeGm([], [{ ok: false, error: 'out_of_budget' }]);
    await table({ gm });
    await screen.findByRole('button', { name: 'Que actúe Ada' });
    const ada = play('Ada');
    fireEvent.click(ada);
    fold();
    const alert = await within(panel()).findByRole('alert');
    expect(alert.textContent).toContain('Ada no ha podido jugar.');
    expect(toggle().textContent).toContain('sin leer');
  });

  test('lets the notices go after a while', async () => {
    const { gm, answer } = slowGm();
    await table({ gm });
    await ask('Ada');
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    answer(0, say('Listo.'));
    await waitFor(() => expect(status().textContent).toBe('Ada ha terminado su turno.'));
    await vi.advanceTimersByTimeAsync(NOTICE_MS - 1);
    expect(status().textContent).toBe('Ada ha terminado su turno.');
    await vi.advanceTimersByTimeAsync(1);
    expect(status().textContent).toBe('');
    vi.useRealTimers();
  });
});

describe('browsing another board during a round', () => {
  test('keeps the one round, its stop button and its result', async () => {
    const { gm, requests, answer } = slowGm();
    await table({
      gm,
      boards: [
        { id: A, name: 'La cripta' },
        { id: B, name: 'El bosque' },
      ],
    });
    await ask('Ada');
    expect(await screen.findByText('Ada está pensando su turno…')).toBeTruthy();
    const picker = screen.getByRole('combobox', { name: 'Tablero' }) as HTMLSelectElement;
    fireEvent.change(picker, { target: { value: B } });
    await screen.findByRole('application', { name: /^Tablero El bosque/ });
    expect(screen.getByText('Ada está pensando su turno…')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Parar los turnos que faltan' })).toBeTruthy();
    expect(play('Bruno').getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(play('Bruno'));
    expect(requests).toHaveLength(1);
    answer(0, say('Listo.'));
    await waitFor(() => expect(within(log()).getByText('Listo.')).toBeTruthy());
    expect(requests).toHaveLength(1);
    expect(requests[0]?.boardId).toBe(A);
  });
});

describe('after the turn of a person', () => {
  test('a roll gives each companion one turn, in order, one after the other', async () => {
    const { gm, requests, answer } = slowGm();
    await table({ gm });
    await screen.findByRole('button', { name: 'Que actúe Ada' });
    roll();
    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0]?.companionId).toBe(ADA);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(requests).toHaveLength(1);
    answer(0, say('Ada mira alrededor.'));
    await waitFor(() => expect(requests).toHaveLength(2));
    expect(requests[1]?.companionId).toBe(BRUNO);
    answer(1, say('Bruno afila la espada.'));
    await waitFor(() => expect(within(log()).getByText('Bruno afila la espada.')).toBeTruthy());
    expect(
      within(log())
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toStrictEqual(['Ada mira alrededor.', 'Bruno afila la espada.']);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(requests).toHaveLength(2);
  });

  test('a turn that comes while the companions play is dropped, so they never loop', async () => {
    const { gm, requests, answer } = slowGm();
    await table({ gm });
    await screen.findByRole('button', { name: 'Que actúe Ada' });
    roll();
    await waitFor(() => expect(requests).toHaveLength(1));
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Tirar' }).getAttribute('aria-disabled'),
      ).toBeNull(),
    );
    roll();
    await new Promise((resolve) => setTimeout(resolve, 20));
    answer(0, say('uno'));
    await waitFor(() => expect(requests).toHaveLength(2));
    answer(1, say('dos'));
    await waitFor(() => expect(within(log()).getByText('dos')).toBeTruthy());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(requests).toHaveLength(2);
  });

  test('moving their own piece is a turn too', async () => {
    const gm = createFakeGm();
    await table({ gm });
    await screen.findByRole('button', { name: 'Que actúe Ada' });
    const canvas = screen.getByRole('application');
    fireEvent.keyDown(canvas, { key: 'Enter' });
    fireEvent.keyDown(canvas, { key: 'ArrowRight' });
    await waitFor(() => expect(gm.companionRequests).toHaveLength(2));
    expect(gm.companionRequests.map(({ companionId }) => companionId)).toStrictEqual([ADA, BRUNO]);
  });

  test('with the automatic play off the companions wait, and the choice is kept', async () => {
    const gm = createFakeGm();
    await table({ gm });
    await screen.findByRole('button', { name: 'Que actúe Ada' });
    fireEvent.click(auto());
    expect((auto() as HTMLInputElement).checked).toBe(false);
    expect(within(panel()).getByText(/dales la palabra tú con su botón/)).toBeTruthy();
    roll();
    await rolled();
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(gm.companionRequests).toHaveLength(0);
    expect(
      Object.entries(localStorage).some(
        ([key, value]) => key.includes('companions.auto') && value === 'off',
      ),
    ).toBe(true);
  });

  test('a table that remembers the automatic play off starts with it off', async () => {
    const { world } = await table();
    cleanup();
    localStorage.setItem(autoCompanionsKey(world.campaignId), 'off');
    await table();
    await screen.findByRole('button', { name: 'Que actúe Ada' });
    expect((auto() as HTMLInputElement).checked).toBe(false);
  });

  test('a failure ends the round: the rest of the companions are not asked', async () => {
    const gm = createFakeGm([], [{ ok: false, error: 'timeout' }]);
    await table({ gm });
    await screen.findByRole('button', { name: 'Que actúe Ada' });
    roll();
    expect(await screen.findByText(/Ada no ha podido jugar\./)).toBeTruthy();
    expect(gm.companionRequests).toHaveLength(1);
  });

  test('a spent budget in a turn says when it comes back', async () => {
    const gm = createFakeGm([], [{ ok: false, error: 'out_of_budget', scope: 'monthly' }]);
    await table({ gm });
    await screen.findByRole('button', { name: 'Que actúe Ada' });
    roll();
    expect(await screen.findByText(/Vuelve el mes que viene/)).toBeTruthy();
  });

  test('the game master can stop the turns that are left', async () => {
    const { gm, requests, answer } = slowGm();
    await table({ gm });
    await screen.findByRole('button', { name: 'Que actúe Ada' });
    roll();
    await waitFor(() => expect(requests).toHaveLength(1));
    fireEvent.click(await screen.findByRole('button', { name: 'Parar los turnos que faltan' }));
    answer(0, say('Ada termina.'));
    expect(await screen.findByText(/Has parado los turnos que faltaban/)).toBeTruthy();
    expect(requests).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Parar los turnos que faltan' })).toBeNull();
  });

  test('with no companions nothing is asked', async () => {
    const gm = createFakeGm();
    await table({ gm, seats: [] });
    await screen.findByRole('link', { name: 'Pídelos desde la campaña' });
    roll();
    await rolled();
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(gm.companionRequests).toHaveLength(0);
  });

  test('moving the piece of a companion is not a turn of a person', async () => {
    const gm = createFakeGm();
    await table({ gm, seats: [seat(1, MINE_CHARACTER, 'Aldara')] });
    await screen.findByRole('button', { name: 'Que actúe Aldara' });
    const canvas = screen.getByRole('application');
    fireEvent.keyDown(canvas, { key: 'Enter' });
    fireEvent.keyDown(canvas, { key: 'ArrowRight' });
    await waitFor(() =>
      expect(document.querySelector('.table-board-status')?.textContent).toBe('Te mueves 5 pies.'),
    );
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(gm.companionRequests).toHaveLength(0);
  });
});

describe('without a board for the group', () => {
  test('says to take the group to one', async () => {
    const world: TableWorld = await tableWorld('gm', [{ id: A, name: 'La cripta' }]);
    world.gateway.setBoards([
      {
        id: A,
        name: 'La cripta',
        version: 1,
        createdAt: '2026-12-01T10:00:00.000Z',
        active: false,
      },
    ]);
    renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
      auth: world.auth,
      campaigns: world.campaignStore.as(USER),
      board: world.gateway,
      seats: world.seats,
    });
    expect(await screen.findByText(/lleva primero al grupo a un tablero/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Que actúe/ })).toBeNull();
  });
});

describe('the host of the board', () => {
  const noSeats = { list: async () => ({ ok: true, value: [] }) };

  const host = (enabled: boolean) => (
    <ServicesProvider
      services={
        {
          seats: noSeats,
          gm: createFakeGm(),
          tableEvents: createFakeTableEvents(),
        } as unknown as Services
      }
    >
      <CompanionsAtTable campaignId="c" boardId={A} enabled={enabled} turn={0}>
        {(floating) => <div data-testid="stage">{floating}</div>}
      </CompanionsAtTable>
    </ServicesProvider>
  );

  test('keeps the stage it wraps when companions come and go', async () => {
    const view = render(host(false));
    const stage = screen.getByTestId('stage');
    expect(within(stage).queryByRole('region', { name: 'Compañeros IA' })).toBeNull();
    view.rerender(host(true));
    expect(await within(stage).findByRole('region', { name: 'Compañeros IA' })).toBeTruthy();
    expect(screen.getByTestId('stage')).toBe(stage);
    view.rerender(host(false));
    expect(screen.getByTestId('stage')).toBe(stage);
    expect(within(stage).queryByRole('region', { name: 'Compañeros IA' })).toBeNull();
  });

  test('stops a round under way when the companions go away', async () => {
    const { gm, requests, answer } = slowGm();
    const seats = {
      list: async () => ({ ok: true, value: [seat(1, ADA, 'Ada'), seat(2, BRUNO, 'Bruno')] }),
    };
    const services = { seats, gm, tableEvents: createFakeTableEvents() } as unknown as Services;
    const hostOf = (enabled: boolean, turn = 0) => (
      <ServicesProvider services={services}>
        <CompanionsAtTable campaignId="c" boardId={A} enabled={enabled} turn={turn}>
          {(floating) => <div>{floating}</div>}
        </CompanionsAtTable>
      </ServicesProvider>
    );
    const view = render(hostOf(true));
    await screen.findByRole('button', { name: 'Que actúe Ada' });
    view.rerender(hostOf(true, 1));
    await waitFor(() => expect(requests).toHaveLength(1));
    view.rerender(hostOf(false, 1));
    answer(0, say('Listo.'));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(requests).toHaveLength(1);
  });
});

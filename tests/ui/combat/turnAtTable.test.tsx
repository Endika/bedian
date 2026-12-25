import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { fitView, NO_INSET } from '../../../src/application/board/editor/viewport';
import type { Resources } from '../../../src/application/combat/CombatGateway';
import { DEFAULT_TABLE_SETTINGS } from '../../../src/domain/campaign/tableSettings';
import { openMap } from '../../domain/board/moveFixtures';
import { fighterCharacter } from '../../domain/character/creationFixtures';
import {
  combatView,
  createFakeCombat,
  entry,
  type FakeCombat,
} from '../../fakes/fakeCombatGateway';
import type { createFakeProfiles } from '../../fakes/fakeProfiles';
import { createFakeTableEvents } from '../../fakes/fakeTableEvents';
import { boardToken } from '../../server/board/boardFixtures';
import { type TableWorld, tableWorld, USER } from '../board/tableWorld';
import { recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';

const A = 'b0000000-0000-4000-8000-00000000000a';
const ALDARA = 'a0000000-0000-4000-8000-0000000000a1';
const ORC = 'a0000000-0000-4000-8000-0000000000f1';
const MERCHANT = 'a0000000-0000-4000-8000-0000000000f2';
const FRIEND = 'a0000000-0000-4000-8000-0000000000f3';
const WALL = 'a0000000-0000-4000-8000-0000000000f4';

beforeEach(() => {
  localStorage.clear();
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
});

const fit = fitView({ width: 8, height: 8 }, { width: 800, height: 600 }, NO_INSET);
const cell = (x: number, y: number) => ({
  clientX: fit.x + (x + 0.5) * fit.cellPx,
  clientY: fit.y + (y + 0.5) * fit.cellPx,
});
const mouse = { pointerType: 'mouse', button: 0, pointerId: 1 };
const canvas = () => screen.getByRole('application');

const resources = (changes: Partial<Resources> = {}): Resources => ({
  movementFeet: 30,
  movementLeftFeet: 30,
  action: true,
  bonus: true,
  reaction: true,
  holdReaction: false,
  threats: [],
  attacksLeft: 1,
  features: [],
  ...changes,
});

const ownTurn = (changes: Partial<Resources> = {}) =>
  combatView(
    [
      entry({
        position: 1,
        label: 'Aldara',
        tokenIds: [ALDARA],
        mine: true,
        current: true,
        resources: resources(changes),
      }),
      entry({ position: 2, label: 'Orco', side: 'foe', tokenIds: [ORC], controller: 'gm' }),
    ],
    { round: 3 },
  );

const SHEET = 'd0000000-0000-4000-8000-0000000000c1';

async function table(
  combat: FakeCombat,
  tweak?: (world: TableWorld) => void,
  role: 'gm' | 'player' = 'player',
  sheet: { profiles?: ReturnType<typeof createFakeProfiles>; armed?: boolean } | null = null,
) {
  const world = await tableWorld(
    role,
    [{ id: A, name: 'La cripta', map: { ...openMap(8, 8), fog: false } }],
    sheet ? SHEET : null,
  );
  if (sheet) {
    await world.characters.as(USER).create(
      fighterCharacter({
        id: SHEET,
        name: 'Aldara',
        equipment:
          sheet.armed === false
            ? []
            : [
                { itemId: 'greatsword', quantity: 1, equipped: true },
                { itemId: 'javelin', quantity: 4, equipped: true },
              ],
      }),
      'srd-5.2',
    );
  }
  await world.campaignStore
    .as(role === 'gm' ? USER : 'owner')
    .setTableSettings(world.campaignId, { ...DEFAULT_TABLE_SETTINGS, distanceUnit: 'm' });
  tweak?.(world);
  const tableEvents = createFakeTableEvents();
  renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
    tableEvents,
    auth: world.auth,
    campaigns: world.campaignStore.as(USER),
    board: world.gateway,
    seats: world.seats,
    combat,
    ...(sheet
      ? {
          characters: world.characters.as(USER),
          ...(sheet.profiles ? { profiles: sheet.profiles } : {}),
        }
      : {}),
  });
  await screen.findByRole('application');
  await waitFor(() => expect(document.querySelector('.piece-overlay')).toBeTruthy());
  return Object.assign(world, { tableEvents });
}

const bar = () => screen.findByRole('group', { name: 'Tu turno' });
const status = () => document.querySelector('.table-board-status')?.textContent;
const costLabel = () => document.querySelector('.piece-cost text')?.textContent;

describe('the bar of the turn', () => {
  test('tells the movement left, and only what is spent', async () => {
    await table(createFakeCombat(ownTurn({ movementLeftFeet: 20, bonus: false })));
    const group = await bar();
    expect(within(group).getByText('Quedan 6 m')).toBeTruthy();
    expect(
      [...group.querySelectorAll('.turn-bar-chip')].map((chip) => chip.textContent),
    ).toStrictEqual(['Adicional gastada']);
    expect(
      within(group)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toStrictEqual(['Esprintar', 'Destrabarse', 'Esquivar', 'Más…']);
  });

  test('sends the act with the creature of the person, and says it is done', async () => {
    const combat = createFakeCombat(ownTurn());
    await table(combat);
    fireEvent.click(within(await bar()).getByRole('button', { name: 'Esquivar' }));
    await waitFor(() =>
      expect(combat.acts).toStrictEqual([
        {
          campaignId: expect.any(String),
          requestKey: expect.any(String),
          tokenId: ALDARA,
          act: { kind: 'action', action: 'dodge' },
        },
      ]),
    );
    await waitFor(() =>
      expect(
        within(screen.getByRole('group', { name: 'Tu turno' })).getByText(
          'Esquivar: hecho con Aldara.',
        ),
      ).toBeTruthy(),
    );
  });

  test('says no more in the next turn what was done in the last one', async () => {
    const combat = createFakeCombat(ownTurn());
    const world = await table(combat);
    fireEvent.click(within(await bar()).getByRole('button', { name: 'Esquivar' }));
    await waitFor(() => expect(screen.getByText('Esquivar: hecho con Aldara.')).toBeTruthy());
    const next = ownTurn();
    for (const viewer of combat.views.keys()) combat.views.set(viewer, { ...next, round: 4 });
    world.tableEvents.emit(world.campaignId, { kind: 'combat' });
    await waitFor(() => expect(screen.queryByText('Esquivar: hecho con Aldara.')).toBeNull());
  });

  test('puts away what the spent action paid for, and says one may still move', async () => {
    await table(createFakeCombat(ownTurn({ action: false, attacksLeft: 0, features: [] })));
    const group = await bar();
    expect(within(group).queryAllByRole('button')).toHaveLength(0);
    expect(within(group).getByText('Acción gastada')).toBeTruthy();
    expect(within(group).getByText('Aún puedes moverte.')).toBeTruthy();
  });

  test('says why a button cannot be used, to the keyboard and the screen reader, and sends nothing', async () => {
    const combat = createFakeCombat(ownTurn({ movementLeftFeet: 0 }));
    await table(combat, (world) => {
      const token = (world.fakes.get(A)?.store.board.tokens ?? []).find(({ id }) => id === ALDARA);
      if (token) token.conditions = ['prone'];
    });
    const stand = within(await bar()).getByRole('button', { name: /Levantarse/ });
    expect(stand.getAttribute('aria-disabled')).toBe('true');
    expect(stand.getAttribute('title')).toBe('No queda movimiento para levantarse.');
    expect(stand.getAttribute('aria-describedby')).toBe(stand.querySelector('span')?.id);
    expect(stand.textContent).toBe('Levantarse (No queda movimiento para levantarse.)');
    stand.focus();
    expect(document.activeElement).toBe(stand);
    fireEvent.click(stand);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(combat.acts).toStrictEqual([]);
  });

  test('says what the server refused, in Spanish', async () => {
    const combat = createFakeCombat(ownTurn());
    await table(combat);
    const group = await bar();
    combat.failure = 'nothing_left';
    fireEvent.click(within(group).getByRole('button', { name: 'Esprintar' }));
    await waitFor(() =>
      expect(screen.getAllByRole('alert').map((alert) => alert.textContent)).toContain(
        'Ya no te queda eso en este turno.',
      ),
    );
    expect(within(group).queryByText(/hecho con/)).toBeNull();
  });

  test('keeps the less used actions behind «Más…», for a screen with little room', async () => {
    await table(createFakeCombat(ownTurn()));
    const actions = (await bar()).querySelector('.turn-bar-actions') as HTMLElement;
    expect(actions.dataset.more).toBe('false');
    fireEvent.click(within(actions).getByRole('button', { name: 'Más…', expanded: false }));
    expect(actions.dataset.more).toBe('true');
    fireEvent.click(within(actions).getByRole('button', { name: 'Menos', expanded: true }));
    expect(actions.dataset.more).toBe('false');
  });

  test('offers to stand up only to a prone creature', async () => {
    const combat = createFakeCombat(ownTurn());
    await table(combat, (world) => {
      const token = (world.fakes.get(A)?.store.board.tokens ?? []).find(({ id }) => id === ALDARA);
      if (token) token.conditions = ['prone'];
    });
    const group = await bar();
    expect(
      within(group)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toStrictEqual(['Levantarse', 'Esprintar', 'Destrabarse', 'Esquivar', 'Más…']);
    fireEvent.click(within(group).getByRole('button', { name: 'Levantarse' }));
    await waitFor(() =>
      expect(combat.acts[0]?.act).toStrictEqual({ kind: 'action', action: 'stand' }),
    );
  });

  test('is not there for a creature that is not the person’s, nor with no combat', async () => {
    const other = combatView([entry({ current: true, tokenIds: [ORC], resources: resources() })]);
    await table(createFakeCombat(other));
    await waitFor(() =>
      expect(screen.getByRole('region', { name: 'Combate Asalto 2' })).toBeTruthy(),
    );
    expect(screen.queryByRole('group', { name: 'Tu turno' })).toBeNull();
  });
});

describe('«Atacar»', () => {
  const sheetTable = (combat: FakeCombat, tweak?: (world: TableWorld) => void) =>
    table(combat, tweak, 'player', {});
  const attack = async () => {
    const button = await within(await bar()).findByRole('button', { name: /^Atacar/ });
    await waitFor(() => expect(button.getAttribute('aria-disabled')).toBeNull());
    return button;
  };
  const picker = () => screen.getByRole('group', { name: /^Elige el/ });
  const choices = () =>
    within(picker())
      .getAllByRole('button')
      .map((button) => button.textContent);

  test('is not offered to a creature that has no sheet', async () => {
    await table(createFakeCombat(ownTurn()));
    await bar();
    expect(screen.queryByRole('button', { name: /^Atacar/ })).toBeNull();
  });

  test('lists the attacks of the sheet, then the hostile creatures in view with their distance, and attacks', async () => {
    const combat = createFakeCombat(ownTurn());
    await sheetTable(combat);
    fireEvent.click(await attack());
    expect(choices()).toStrictEqual([
      'Espadón +5, 2d6+3 cortante',
      'Jabalina +5, 1d6+3 perforante',
      'Ataque sin armas +5, 4 contundente',
      'Cancelar',
    ]);
    fireEvent.click(within(picker()).getAllByRole('button')[0] as HTMLElement);
    expect(choices()).toStrictEqual(['Orco, a 4,5 m', 'Volver', 'Cancelar']);
    fireEvent.click(within(picker()).getByRole('button', { name: 'Orco, a 4,5 m' }));
    await waitFor(() => expect(combat.acts).toHaveLength(1));
    expect(combat.acts[0]).toMatchObject({
      tokenId: ALDARA,
      act: { kind: 'attack', targetId: ORC, source: { weaponId: expect.any(String) } },
    });
    expect(screen.queryByRole('group', { name: /^Elige el/ })).toBeNull();
  });

  test('brings the board back on a narrow screen that had it out of sight, to choose the target', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query) =>
        ({
          matches: false,
          media: query,
          addEventListener: () => {},
          removeEventListener: () => {},
        }) as unknown as MediaQueryList,
    );
    await sheetTable(createFakeCombat(ownTurn()));
    const board = document.getElementById('table-panel-board') as HTMLElement;
    fireEvent.click(screen.getByRole('button', { name: 'Agrandar el chat' }));
    fireEvent.click(await attack());
    expect(board.dataset.shown).toBe('false');
    fireEvent.click(within(picker()).getAllByRole('button')[0] as HTMLElement);
    await waitFor(() => expect(board.dataset.shown).toBe('true'));
    fireEvent.click(within(picker()).getByRole('button', { name: 'Cancelar' }));
    expect(board.dataset.shown).toBe('true');
  });

  test('goes straight to the target when the sheet has only one attack', async () => {
    const combat = createFakeCombat(ownTurn());
    await table(combat, undefined, 'player', { armed: false });
    fireEvent.click(await attack());
    expect(
      screen.getByRole('group', { name: 'Elige el objetivo de «Ataque sin armas»' }),
    ).toBeTruthy();
    expect(within(picker()).queryByRole('button', { name: 'Volver' })).toBeNull();
  });

  test('tells the result at once, with the armour class only when the server gave it', async () => {
    const combat = createFakeCombat(ownTurn());
    combat.acted = {
      round: 3,
      position: 1,
      attack: { total: 17, natural: 12, outcome: 'hit', against: null, damage: 6, fell: null },
      saves: [],
    };
    await sheetTable(combat);
    fireEvent.click(await attack());
    fireEvent.click(within(picker()).getAllByRole('button')[0] as HTMLElement);
    fireEvent.click(within(picker()).getByRole('button', { name: /^Orco/ }));
    const live = await waitFor(() => {
      const text = [...document.querySelectorAll('[role="status"]')]
        .map((node) => node.textContent)
        .find((one) => one?.includes('contra Orco'));
      expect(text).toBeTruthy();
      return text as string;
    });
    expect(live).toMatch(/contra Orco: 17\. Impacta\. 6 de daño\.$/);
    expect(live).not.toContain('CA');
  });

  test('takes a tap on the creature on the board as the choice of the target', async () => {
    const combat = createFakeCombat(ownTurn());
    await sheetTable(combat);
    fireEvent.click(await attack());
    fireEvent.click(within(picker()).getAllByRole('button')[0] as HTMLElement);
    fireEvent.pointerDown(canvas(), { ...mouse, ...cell(4, 4) });
    await waitFor(() => expect(combat.acts[0]).toMatchObject({ act: { targetId: ORC } }));
    expect(screen.queryByRole('group', { name: /^Elige el/ })).toBeNull();
  });

  const crowd = (world: TableWorld) => {
    const tokens = world.fakes.get(A)?.store.board.tokens ?? [];
    tokens.push(
      boardToken({
        id: MERCHANT,
        label: 'Mercader',
        side: 'neutral',
        x: 2,
        y: 0,
        visibleToParty: true,
      }),
      boardToken({ id: FRIEND, label: 'Aria', side: 'party', x: 0, y: 2, visibleToParty: true }),
      boardToken({ id: WALL, label: 'Estatua', side: 'ambient', x: 3, y: 0, visibleToParty: true }),
    );
  };

  test('lists the hostile first, then the neutral and then the own side, the last two in words', async () => {
    await sheetTable(createFakeCombat(ownTurn()), crowd);
    fireEvent.click(await attack());
    fireEvent.click(within(picker()).getAllByRole('button')[0] as HTMLElement);
    expect(
      within(picker())
        .getAllByRole('button')
        .map((button) => button.textContent)
        .slice(0, 3),
    ).toStrictEqual([
      'Orco, a 4,5 m',
      'Mercader (Neutral), a 1,5 m',
      'Aria (Mismo bando), a 1,5 m',
    ]);
    expect(within(picker()).queryByText(/Estatua/)).toBeNull();
  });

  test('attacks a neutral creature tapped on the board at once', async () => {
    const combat = createFakeCombat(ownTurn());
    await sheetTable(combat, crowd);
    fireEvent.click(await attack());
    fireEvent.click(within(picker()).getAllByRole('button')[0] as HTMLElement);
    fireEvent.pointerDown(canvas(), { ...mouse, ...cell(2, 0) });
    await waitFor(() => expect(combat.acts[0]).toMatchObject({ act: { targetId: MERCHANT } }));
  });

  test('asks again before it hits one of its own side, on the board or from the list', async () => {
    const combat = createFakeCombat(ownTurn());
    await sheetTable(combat, crowd);
    fireEvent.click(await attack());
    fireEvent.click(within(picker()).getAllByRole('button')[0] as HTMLElement);
    fireEvent.pointerDown(canvas(), { ...mouse, ...cell(0, 2) });
    expect(combat.acts).toStrictEqual([]);
    expect(
      document.querySelector('[role="status"].visually-hidden, .visually-hidden[role="status"]')
        ?.textContent,
    ).toContain('«Aria» es de tu bando. Vuelve a elegir');
    fireEvent.click(within(picker()).getByRole('button', { name: /^Aria/ }));
    await waitFor(() => expect(combat.acts[0]).toMatchObject({ act: { targetId: FRIEND } }));
    expect(combat.acts).toHaveLength(1);
  });

  test('leaves with Escape from the attacks and from the targets, and gives the focus back', async () => {
    await sheetTable(createFakeCombat(ownTurn()));
    const button = await attack();
    fireEvent.click(button);
    await waitFor(() => expect(document.activeElement?.closest('.turn-bar-picker')).toBeTruthy());
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('group', { name: /^Elige el/ })).toBeNull();
    expect(document.activeElement).toBe(button);
    fireEvent.click(button);
    fireEvent.click(within(picker()).getAllByRole('button')[0] as HTMLElement);
    fireEvent.keyDown(document, { key: 'a' });
    expect(picker()).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('group', { name: /^Elige el/ })).toBeNull();
  });

  test('says there is nobody to attack when no hostile creature is in view', async () => {
    await sheetTable(createFakeCombat(ownTurn()), (world) => {
      const orc = (world.fakes.get(A)?.store.board.tokens ?? []).find(({ id }) => id === ORC);
      if (orc) orc.visibleToParty = false;
    });
    fireEvent.click(await attack());
    fireEvent.click(within(picker()).getAllByRole('button')[0] as HTMLElement);
    expect(
      within(picker()).getByText('No hay criaturas a la vista a las que atacar.'),
    ).toBeTruthy();
  });

  test('says what the server refused', async () => {
    const combat = createFakeCombat(ownTurn());
    await sheetTable(combat);
    fireEvent.click(await attack());
    fireEvent.click(within(picker()).getAllByRole('button')[0] as HTMLElement);
    combat.failure = 'out_of_range';
    fireEvent.click(within(picker()).getByRole('button', { name: /^Orco/ }));
    await waitFor(() =>
      expect(screen.getAllByRole('alert').map((alert) => alert.textContent)).toContain(
        'El objetivo queda fuera de alcance.',
      ),
    );
  });

  test('is put away when the turn has no attack left', async () => {
    await sheetTable(createFakeCombat(ownTurn({ action: false, attacksLeft: 0, features: [] })));
    await bar();
    expect(screen.queryByRole('button', { name: /^Atacar/ })).toBeNull();
  });

  test('reads the sheet of a character cast at a table the person runs as one of the party', async () => {
    const combat = createFakeCombat(ownTurn());
    combat.views.set('gm', ownTurn());
    await table(
      combat,
      (world) => {
        const token = (world.fakes.get(A)?.store.board.tokens ?? []).find(
          ({ id }) => id === ALDARA,
        );
        if (token) token.ownerId = 'someone-else';
      },
      'gm',
      {},
    );
    await attack();
  });

  test('closes when the turn goes away, and the board takes taps as before', async () => {
    const combat = createFakeCombat(ownTurn());
    const world = await sheetTable(combat);
    fireEvent.click(await attack());
    expect(picker()).toBeTruthy();
    combat.views.set('party', combatView([entry({ position: 2, current: true })], { round: 3 }));
    world.tableEvents.emit(world.campaignId, { kind: 'combat' });
    await waitFor(() => expect(screen.queryByRole('group', { name: /^Elige el/ })).toBeNull());
    expect(screen.queryByRole('group', { name: 'Tu turno' })).toBeNull();
  });
});

describe('the bar in a slot of several creatures', () => {
  const pack = () =>
    combatView([
      entry({
        current: true,
        label: 'Orco',
        side: 'foe',
        count: 2,
        tokenIds: [ORC, ALDARA],
        controller: 'gm',
        resources: resources(),
      }),
    ]);

  test('says which creature acts, and acts with the one the game master chooses', async () => {
    const combat = createFakeCombat(pack());
    combat.views.set('gm', pack());
    await table(combat, undefined, 'gm');
    const group = await bar();
    const chooser = within(group).getByRole('combobox', { name: 'Actúa con' }) as HTMLSelectElement;
    expect(chooser.value).toBe(ORC);
    expect([...chooser.options].map((option) => option.textContent)).toStrictEqual([
      'Orco',
      'Aldara',
    ]);
    fireEvent.change(chooser, { target: { value: ALDARA } });
    fireEvent.click(within(group).getByRole('button', { name: 'Destrabarse' }));
    await waitFor(() => expect(combat.acts[0]).toMatchObject({ tokenId: ALDARA }));
    await waitFor(() =>
      expect(within(group).getByText('Destrabarse: hecho con Aldara.')).toBeTruthy(),
    );
  });

  test('each creature has its own action: the first spent it, the second has not', async () => {
    const spent = resources({ action: false });
    const view = combatView([
      entry({
        current: true,
        label: 'Orco',
        side: 'foe',
        count: 2,
        tokenIds: [ORC, ALDARA],
        controller: 'gm',
        resources: spent,
        creatures: [
          { tokenId: ORC, resources: spent },
          { tokenId: ALDARA, resources: resources() },
        ],
      }),
    ]);
    const combat = createFakeCombat(view);
    combat.views.set('gm', view);
    await table(combat, undefined, 'gm');
    const group = await bar();
    const dash = () => within(group).queryByRole('button', { name: 'Esprintar' });
    expect(dash()).toBeNull();
    fireEvent.change(within(group).getByRole('combobox', { name: 'Actúa con' }), {
      target: { value: ALDARA },
    });
    expect(dash()?.getAttribute('aria-disabled')).toBeNull();
  });
});

describe('the board in a combat', () => {
  test('rings the creature in turn, with a solid ring that the selection does not hide', async () => {
    await table(createFakeCombat(ownTurn()));
    await waitFor(() => expect(document.querySelector('.piece-turn')).toBeTruthy());
    expect(document.querySelectorAll('.piece-turn')).toHaveLength(1);
    expect(document.querySelector('.piece-turn')?.getAttribute('data-turn')).toBe(ALDARA);
  });

  test('rings nobody out of a combat, nor a creature the person does not see', async () => {
    await table(createFakeCombat(null));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(document.querySelector('.piece-turn')).toBeNull();
    const unseen = combatView([entry({ current: true, tokenIds: ['gone'] })]);
    cleanup();
    await table(createFakeCombat(unseen));
    await waitFor(() => expect(screen.getByRole('region', { name: /Combate/ })).toBeTruthy());
    expect(document.querySelector('.piece-turn')).toBeNull();
  });

  test('counts what is left of the turn: a route that does not reach says so', async () => {
    await table(createFakeCombat(ownTurn({ movementLeftFeet: 10 })));
    await bar();
    fireEvent.pointerDown(canvas(), { ...mouse, ...cell(1, 1) });
    fireEvent.pointerMove(canvas(), { ...mouse, ...cell(5, 1) });
    await waitFor(() => expect(costLabel()).toBe('6 m: no te llega, te quedan 3 m'));
    fireEvent.pointerUp(canvas(), { ...mouse, ...cell(5, 1) });
    await waitFor(() =>
      expect(status()).toBe('Queda lejos: te quedan 3 m de movimiento en este turno.'),
    );
  });

  test('lets it walk what is left of the turn', async () => {
    const world = await table(createFakeCombat(ownTurn({ movementLeftFeet: 10 })));
    await bar();
    fireEvent.pointerDown(canvas(), { ...mouse, ...cell(1, 1) });
    fireEvent.pointerMove(canvas(), { ...mouse, ...cell(3, 1) });
    await waitFor(() => expect(costLabel()).toBe('3 m'));
    fireEvent.pointerUp(canvas(), { ...mouse, ...cell(3, 1) });
    await waitFor(() => expect(status()).toContain('Te mueves'));
    const moved = world.fakes.get(A)?.store.board.tokens.find(({ id }) => id === ALDARA);
    expect(moved).toMatchObject({ x: 3, y: 1 });
  });

  test('tells a prone creature to stand up, in the preview and after the drop, and sends no move', async () => {
    const world = await table(createFakeCombat(ownTurn()), (made) => {
      const token = (made.fakes.get(A)?.store.board.tokens ?? []).find(({ id }) => id === ALDARA);
      if (token) token.conditions = ['prone'];
    });
    await bar();
    fireEvent.pointerDown(canvas(), { ...mouse, ...cell(1, 1) });
    fireEvent.pointerMove(canvas(), { ...mouse, ...cell(3, 1) });
    await waitFor(() => expect(costLabel()).toBe('Derribado: levántate primero'));
    fireEvent.pointerUp(canvas(), { ...mouse, ...cell(3, 1) });
    await waitFor(() =>
      expect(status()).toBe('Derribado: hay que levantarse antes de echar a andar.'),
    );
    const still = world.fakes.get(A)?.store.board.tokens.find(({ id }) => id === ALDARA);
    expect(still).toMatchObject({ x: 1, y: 1 });
  });
});

describe('a feature that touches somebody', () => {
  const hands = { id: 'lay-on-hands', economy: 'bonus', uses: { left: 10, max: 10 } } as const;
  const hurt = { hpCurrent: 3, hpMax: 10 };
  const wounded = (world: TableWorld) => {
    const tokens = world.fakes.get(A)?.store.board.tokens ?? [];
    const aria = { id: FRIEND, label: 'Aria', side: 'party', x: 0, y: 2 } as const;
    tokens.push(boardToken({ ...aria, visibleToParty: true, ...hurt }));
  };
  const open = async (combat: FakeCombat, tweak = wounded) => {
    await table(combat, tweak);
    fireEvent.click(within(await bar()).getByRole('button', { name: 'Imponer las manos (10)' }));
    return screen.findByRole('group', { name: 'Elige el objetivo de «Imponer las manos»' });
  };

  test('asks whom, and how many hit points if it is not all that is lacking', async () => {
    const combat = createFakeCombat(ownTurn({ features: [hands] }));
    const group = await open(combat);
    expect(combat.acts).toStrictEqual([]);
    fireEvent.input(within(group).getByLabelText('Puntos de golpe'), { target: { value: '4' } });
    fireEvent.click(within(group).getByRole('button', { name: 'Aria (3/10 PG)' }));
    await waitFor(() =>
      expect(combat.acts[0]?.act).toStrictEqual({
        kind: 'action',
        action: 'lay-on-hands',
        targetId: FRIEND,
        amount: 4,
      }),
    );
    expect(await screen.findByText('Imponer las manos: hecho con Aldara.')).toBeTruthy();
    expect(screen.queryByRole('group', { name: /^Elige el/ })).toBeNull();
  });

  test('takes a tap on the board, and leaves the amount to the server when none is written', async () => {
    const combat = createFakeCombat(ownTurn({ features: [hands] }));
    await open(combat);
    fireEvent.pointerDown(canvas(), { ...mouse, ...cell(4, 4) });
    expect(combat.acts).toStrictEqual([]);
    expect(screen.getByText('Nadie a tu alcance lo necesita.')).toBeTruthy();
    fireEvent.pointerDown(canvas(), { ...mouse, ...cell(0, 2) });
    await waitFor(() =>
      expect(combat.acts[0]?.act).toStrictEqual({
        kind: 'action',
        action: 'lay-on-hands',
        targetId: FRIEND,
      }),
    );
  });

  test('strikes a foe from the list, asks again before one of its side, and tells what came of it', async () => {
    const blow = { id: 'bonus-strike', economy: 'bonus', uses: null } as const;
    const combat = createFakeCombat(ownTurn({ features: [blow] }));
    combat.acted = {
      round: 3,
      position: 1,
      attack: { total: 17, natural: 12, outcome: 'hit', against: null, damage: 6, fell: null },
      saves: [],
    };
    await table(combat, wounded);
    const start = () => screen.getByRole('button', { name: 'Golpe adicional' });
    await bar();
    fireEvent.click(start());
    const group = () =>
      screen.getByRole('group', { name: 'Elige el objetivo de «Golpe adicional»' });
    expect(within(group()).queryByLabelText('Puntos de golpe')).toBeNull();
    fireEvent.click(within(group()).getByRole('button', { name: /^Aria/ }));
    expect(combat.acts).toStrictEqual([]);
    fireEvent.click(within(group()).getByRole('button', { name: /^Orco/ }));
    await waitFor(() =>
      expect(combat.acts[0]?.act).toStrictEqual({
        kind: 'action',
        action: 'bonus-strike',
        targetId: ORC,
      }),
    );
    expect(
      await screen.findByText('Golpe adicional contra Orco: 17. Impacta. 6 de daño.'),
    ).toBeTruthy();
  });

  test('says when nobody needs it, and is left with Escape', async () => {
    const combat = createFakeCombat(ownTurn({ features: [hands] }));
    const group = await open(combat, (world) => {
      const own = (world.fakes.get(A)?.store.board.tokens ?? []).find(({ id }) => id === ALDARA);
      Object.assign(own as object, { hpCurrent: 10, hpMax: 10 });
    });
    expect(within(group).getByText('Nadie a tu alcance lo necesita.')).toBeTruthy();
    expect(within(group).queryByLabelText('Puntos de golpe')).toBeNull();
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('group', { name: /^Elige el/ })).toBeNull());
  });
});

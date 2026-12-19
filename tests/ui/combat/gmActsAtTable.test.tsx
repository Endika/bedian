import { cleanup, createEvent, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { fitView, NO_INSET } from '../../../src/application/board/editor/viewport';
import type { Resources } from '../../../src/application/combat/CombatGateway';
import type { Monster } from '../../../src/domain/rules/RuleProfile';
import { openMap } from '../../domain/board/moveFixtures';
import { monster } from '../../fakes/compendiumData';
import {
  combatView,
  createFakeCombat,
  entry,
  type FakeCombat,
} from '../../fakes/fakeCombatGateway';
import { createFakeCompendium } from '../../fakes/fakeCompendium';
import { createFakeProfiles } from '../../fakes/fakeProfiles';
import { createFakeTableEvents } from '../../fakes/fakeTableEvents';
import { type TableWorld, tableWorld, USER } from '../board/tableWorld';
import { recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';

const A = 'b0000000-0000-4000-8000-00000000000a';
const ALDARA = 'a0000000-0000-4000-8000-0000000000a1';
const ORC = 'a0000000-0000-4000-8000-0000000000f1';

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
const stageBox = () => document.querySelector('.table-board-stage') as HTMLElement;
const status = () => document.querySelector('.table-board-status')?.textContent;

const resources: Resources = {
  movementFeet: 30,
  movementLeftFeet: 30,
  action: true,
  bonus: true,
  reaction: true,
  holdReaction: false,
  threats: [],
  attacksLeft: 1,
};

const entryOf = (damageTypeId = 'slashing') => ({
  name: 'Cimitarra',
  description: '',
  attack: {
    range: 'melee' as const,
    bonus: 4,
    reachMetres: 1.5,
    normalMetres: null,
    longMetres: null,
    damage: [{ dice: '1d6+2', damageTypeId }],
  },
  save: null,
});

const breath = {
  name: 'Aliento de una largura de nombre que no cabe en una sola línea del menú',
  description: '',
  attack: null,
  save: {
    abilityId: 'dex' as const,
    dc: 13,
    halfOnSuccess: true,
    damage: [{ dice: '2d6', damageTypeId: 'fire' }],
  },
};

const orcBlock = (changes: Partial<Monster> = {}) =>
  monster({
    id: 'orc',
    name: 'Orco',
    actions: [entryOf(), breath],
    bonusActions: [{ ...entryOf(), name: 'Golpe rápido' }],
    ...changes,
  });

const orcTurn = () =>
  combatView(
    [
      entry({
        position: 1,
        label: 'Orco',
        side: 'foe',
        tokenIds: [ORC],
        controller: 'gm',
        current: true,
        resources,
      }),
      entry({ position: 2, label: 'Aldara', tokenIds: [ALDARA], mine: true, controller: 'player' }),
    ],
    { round: 3 },
  );

type Setup = {
  block?: Monster | null;
  compendium?: ReturnType<typeof createFakeCompendium>;
  profiles?: ReturnType<typeof createFakeProfiles>;
  monsterId?: string | null;
  view?: ReturnType<typeof orcTurn>;
};

async function table(combat: FakeCombat, setup: Setup = {}) {
  const world = await tableWorld('gm', [
    { id: A, name: 'La cripta', map: { ...openMap(8, 8), fog: false } },
  ]);
  const tokens = (world.fakes.get(A) as NonNullable<ReturnType<TableWorld['fakes']['get']>>).store
    .board.tokens;
  const orc = tokens.find(({ id }) => id === ORC);
  if (orc) orc.monsterId = setup.monsterId === undefined ? 'orc' : setup.monsterId;
  combat.views.set('gm', setup.view ?? orcTurn());
  const block = setup.block === undefined ? orcBlock() : setup.block;
  const compendium =
    setup.compendium ??
    createFakeCompendium({
      async monster(id) {
        return block !== null && block.id === id ? block : null;
      },
    });
  renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
    tableEvents: createFakeTableEvents(),
    auth: world.auth,
    campaigns: world.campaignStore.as(USER),
    board: world.gateway,
    seats: world.seats,
    combat,
    compendium,
    ...(setup.profiles ? { profiles: setup.profiles } : {}),
  });
  await screen.findByRole('application');
  await waitFor(() => expect(document.querySelector('.piece-overlay')).toBeTruthy());
  await screen.findByRole('group', { name: 'Tu turno' });
  return world;
}

const openMenuAt = async (x: number, y: number, name: string) => {
  fireEvent(stageBox(), createEvent.contextMenu(stageBox(), cell(x, y)));
  await screen.findByRole('menu', { name });
};
const orcMenu = () => openMenuAt(4, 4, 'Ficha de Orco');
const pick = (name: string | RegExp) =>
  fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name }));
const panel = () => document.querySelector('.token-menu-acts') as HTMLElement;
const button = (name: string | RegExp) => within(panel()).getByRole('button', { name });
const type = (label: string | RegExp, value: string) =>
  fireEvent.input(within(panel()).getByLabelText(label), { target: { value } });
const choose = (label: string | RegExp, value: string) =>
  fireEvent.change(within(panel()).getByLabelText(label), { target: { value } });
const alert = () => within(panel()).queryByRole('alert')?.textContent;

describe('the menu of the creature in turn', () => {
  test('offers attacking, a saving throw and ending the turn, and the creature not in turn only its usual entries', async () => {
    await table(createFakeCombat(orcTurn()));
    await orcMenu();
    const items = within(screen.getByRole('menu'))
      .getAllByRole('menuitem')
      .map((item) => item.textContent);
    expect(items.slice(0, 4)).toStrictEqual([
      'Ver ficha',
      'Atacar con…',
      'Salvación…',
      'Terminar turno',
    ]);
    fireEvent.keyDown(document, { key: 'Escape' });
    await openMenuAt(1, 1, 'Ficha de Aldara');
    expect(screen.queryByRole('menuitem', { name: 'Atacar con…' })).toBeNull();
  });

  test('ends the turn of the creature from its menu, and closes', async () => {
    const combat = createFakeCombat(orcTurn());
    await table(combat);
    await orcMenu();
    pick('Terminar turno');
    await waitFor(() =>
      expect(combat.calls.some((call) => call.startsWith('end-turn:3:1:'))).toBe(true),
    );
    expect(screen.queryByRole('menu')).toBeNull();
  });
});

describe('«Atacar con…»', () => {
  const start = async (setup: Setup = {}) => {
    const combat = createFakeCombat(orcTurn());
    const world = await table(combat, setup);
    await orcMenu();
    pick('Atacar con…');
    return { combat, world };
  };

  test('lists the attacks of the stat block with what they spend, and one made up, and focuses the first', async () => {
    await start();
    expect(within(panel()).getByText('Atacar con…', { selector: 'legend' })).toBeTruthy();
    await within(panel()).findByRole('button', { name: /^Cimitarra/ });
    await waitFor(() => expect(document.activeElement?.closest('.token-menu-acts')).toBeTruthy());
    expect(
      within(panel())
        .getAllByRole('button')
        .map((one) => one.textContent),
    ).toStrictEqual([
      'Cimitarra +4, 1d6+2 cortante',
      'Golpe rápido +4, 1d6+2 cortante (adicional)',
      'Ataque a medida…',
      'Cancelar',
    ]);
  });

  test('sends the attack of the entry with what it spends, and says what came of it', async () => {
    const { combat } = await start();
    fireEvent.click(await within(panel()).findByRole('button', { name: /^Golpe rápido/ }));
    expect(within(panel()).getByText('Elige el objetivo de «Golpe rápido»')).toBeTruthy();
    fireEvent.click(button(/^Aldara/));
    await waitFor(() =>
      expect(combat.acts).toStrictEqual([
        {
          campaignId: expect.any(String),
          requestKey: expect.any(String),
          tokenId: ORC,
          act: {
            kind: 'attack',
            targetId: ALDARA,
            source: { entry: 'Golpe rápido' },
            economy: 'bonus',
          },
        },
      ]),
    );
    await waitFor(() => expect(status()).toContain('Golpe rápido contra Aldara'));
    expect(screen.queryByRole('menu')).toBeNull();
  });

  test('lists the creatures that may be attacked with how far, hostile first, and none for the fallen', async () => {
    await start();
    fireEvent.click(await within(panel()).findByRole('button', { name: /^Cimitarra/ }));
    expect(
      within(panel())
        .getAllByRole('button')
        .map((one) => one.textContent),
    ).toStrictEqual(['Aldara, a 4,5 m', 'Volver', 'Cancelar']);
  });

  test('makes one up: asks for what is missing, says what is wrong, and sends what the form holds', async () => {
    const { combat } = await start();
    fireEvent.click(await within(panel()).findByRole('button', { name: 'Ataque a medida…' }));
    expect(within(panel()).getByText('Ataque a medida', { selector: 'legend' })).toBeTruthy();
    fireEvent.submit(panel().querySelector('form') as HTMLFormElement);
    expect(alert()).toBe('El bonificador es un número entero, de -100 a 100.');
    type('Bonificador al ataque', '+6');
    fireEvent.submit(panel().querySelector('form') as HTMLFormElement);
    expect(alert()).toBe('El daño son dados como 2d6+3, o un número.');
    type(/^Daño/, '2d8+4');
    fireEvent.submit(panel().querySelector('form') as HTMLFormElement);
    expect(alert()).toBe('Elige el tipo de daño.');
    choose('Tipo de daño', 'fire');
    choose('Alcance', 'ranged');
    fireEvent.submit(panel().querySelector('form') as HTMLFormElement);
    expect(alert()).toBeUndefined();
    fireEvent.click(button(/^Aldara/));
    await waitFor(() =>
      expect(combat.acts[0]?.act).toStrictEqual({
        kind: 'attack',
        targetId: ALDARA,
        source: { custom: { bonus: 6, damage: '2d8+4', damageTypeId: 'fire', range: 'ranged' } },
        economy: 'action',
      }),
    );
  });

  test('takes any other range as melee', async () => {
    const { combat } = await start();
    fireEvent.click(await within(panel()).findByRole('button', { name: 'Ataque a medida…' }));
    type('Bonificador al ataque', '2');
    type(/^Daño/, '5');
    choose('Tipo de daño', 'fire');
    choose('Alcance', 'ranged');
    choose('Alcance', 'melee');
    fireEvent.submit(panel().querySelector('form') as HTMLFormElement);
    fireEvent.click(button(/^Aldara/));
    await waitFor(() =>
      expect(combat.acts[0]?.act).toMatchObject({ source: { custom: { range: 'melee' } } }),
    );
  });

  test('goes back from the targets to the attacks, and from the form to the attacks, and cancels back to the menu', async () => {
    await start();
    fireEvent.click(await within(panel()).findByRole('button', { name: /^Cimitarra/ }));
    fireEvent.click(button('Volver'));
    expect(within(panel()).getByText('Atacar con…', { selector: 'legend' })).toBeTruthy();
    fireEvent.click(button('Ataque a medida…'));
    fireEvent.click(button('Volver'));
    expect(button(/^Cimitarra/)).toBeTruthy();
    fireEvent.click(button('Cancelar'));
    expect(screen.getByRole('menu', { name: 'Ficha de Orco' })).toBeTruthy();
    expect(document.querySelector('.token-menu-acts')).toBeNull();
  });

  test('is left with Escape', async () => {
    await start();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(document.querySelector('.token-menu-acts')).toBeNull();
    expect(screen.getByRole('menu', { name: 'Ficha de Orco' })).toBeTruthy();
  });

  test('stays open and says why when the server refuses', async () => {
    const { combat } = await start();
    fireEvent.click(await within(panel()).findByRole('button', { name: /^Cimitarra/ }));
    combat.failure = 'out_of_range';
    fireEvent.click(button(/^Aldara/));
    await waitFor(() => expect(alert()).toBe('El objetivo queda fuera de alcance.'));
    expect(screen.getByRole('group', { name: /^Elige el objetivo/ })).toBeTruthy();
  });

  test('says it is reading the stat block, and then offers it', async () => {
    const noop = () => {};
    let release = noop;
    const compendium = createFakeCompendium({
      async monster() {
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return orcBlock();
      },
    });
    await start({ compendium });
    expect(within(panel()).getByText('Leyendo la ficha de la criatura…')).toBeTruthy();
    await waitFor(() => expect(release).not.toBe(noop));
    release();
    await within(panel()).findByRole('button', { name: /^Cimitarra/ });
    expect(within(panel()).queryByText('Leyendo la ficha de la criatura…')).toBeNull();
  });

  test.each([
    [
      'a monster the book does not have',
      { block: null },
      'No se ha podido leer la ficha de la criatura. Puedes hacerlo a medida.',
    ],
    [
      'a creature that is no monster',
      { monsterId: null },
      'Esta criatura no tiene ficha de monstruo: hazlo a medida.',
    ],
    [
      'a stat block with no attack',
      { block: orcBlock({ actions: [], bonusActions: [] }) },
      'Su ficha no trae ninguno: hazlo a medida.',
    ],
  ] as const)('says so for %s, and still lets it be made up', async (_name, setup, said) => {
    await start(setup);
    await waitFor(() => expect(within(panel()).getByText(said)).toBeTruthy());
    expect(
      within(panel())
        .getAllByRole('button')
        .map((one) => one.textContent),
    ).toContain('Ataque a medida…');
  });

  test('says so when the stat block cannot be read at all', async () => {
    const profiles = createFakeProfiles();
    profiles.failNext(9);
    await start({ profiles });
    await waitFor(() =>
      expect(within(panel()).getByText(/No se ha podido leer la ficha/)).toBeTruthy(),
    );
  });

  test('has long names that wrap and entries that are all buttons of the menu', async () => {
    await start({ block: orcBlock({ actions: [{ ...entryOf(), name: 'N'.repeat(70) }] }) });
    const long = await within(panel()).findByRole('button', { name: /^N{70}/ });
    expect(long.classList.contains('token-menu-wrap')).toBe(true);
  });

  test('with no target to attack says so', async () => {
    const world = await tableWorld('gm', [
      { id: A, name: 'La cripta', map: { ...openMap(8, 8), fog: false } },
    ]);
    cleanup();
    const combat = createFakeCombat(orcTurn());
    const tokens = (world.fakes.get(A) as NonNullable<ReturnType<TableWorld['fakes']['get']>>).store
      .board.tokens;
    for (const one of tokens) if (one.id === ALDARA) one.hpState = 'down';
    combat.views.set('gm', orcTurn());
    renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
      tableEvents: createFakeTableEvents(),
      auth: world.auth,
      campaigns: world.campaignStore.as(USER),
      board: world.gateway,
      seats: world.seats,
      combat,
    });
    await screen.findByRole('application');
    await waitFor(() => expect(document.querySelector('.piece-overlay')).toBeTruthy());
    await screen.findByRole('group', { name: 'Tu turno' });
    await orcMenu();
    pick('Atacar con…');
    fireEvent.click(await within(panel()).findByRole('button', { name: 'Ataque a medida…' }));
    type('Bonificador al ataque', '1');
    type(/^Daño/, '1');
    choose('Tipo de daño', 'fire');
    fireEvent.submit(panel().querySelector('form') as HTMLFormElement);
    expect(within(panel()).getByText('No hay criaturas a la vista a las que atacar.')).toBeTruthy();
  });
});

describe('«Salvación…»', () => {
  const start = async (setup: Setup = {}) => {
    const combat = createFakeCombat(orcTurn());
    const world = await table(combat, setup);
    await orcMenu();
    pick('Salvación…');
    return { combat, world };
  };

  test('lists the saving throws of the stat block, with the ability, difficulty and damage', async () => {
    await start();
    expect(within(panel()).getByText('Salvación…', { selector: 'legend' })).toBeTruthy();
    await within(panel()).findByRole('button', { name: /^Aliento/ });
    const names = within(panel())
      .getAllByRole('button')
      .map((one) => one.textContent);
    expect(names[0]).toMatch(
      /^Aliento de una largura.*: salvación de .* CD 13, 2d6 .*, mitad si la supera$/,
    );
    expect(names.slice(1)).toStrictEqual(['Salvación a medida…', 'Cancelar']);
  });

  test('asks the saving throw of the creatures ticked, and says how each did', async () => {
    const { combat } = await start();
    combat.acted = {
      round: 3,
      position: 1,
      attack: null,
      saves: [{ tokenId: ALDARA, total: 9, natural: 6, outcome: 'failure', damage: 7, fell: null }],
    };
    fireEvent.click(await within(panel()).findByRole('button', { name: /^Aliento/ }));
    expect(
      within(panel()).getByText('Elige quién hace la salvación', { selector: 'legend' }),
    ).toBeTruthy();
    fireEvent.click(button('Pedir salvación'));
    expect(alert()).toBe('Marca al menos a una criatura.');
    const box = within(panel()).getByRole('checkbox', { name: /^Aldara/ });
    fireEvent.click(box);
    fireEvent.click(box);
    fireEvent.click(button('Pedir salvación'));
    expect(alert()).toBe('Marca al menos a una criatura.');
    fireEvent.click(box);
    fireEvent.click(button('Pedir salvación'));
    await waitFor(() =>
      expect(combat.acts[0]).toMatchObject({
        tokenId: ORC,
        act: {
          kind: 'save',
          targetIds: [ALDARA],
          source: { entry: expect.stringMatching(/^Aliento/) },
          economy: 'action',
        },
      }),
    );
    await waitFor(() => expect(status()).toContain('Aldara: 9, falla, 7 de daño.'));
    expect(screen.queryByRole('menu')).toBeNull();
  });

  test('says the result is in the chat when the server tells none', async () => {
    const { combat } = await start();
    fireEvent.click(await within(panel()).findByRole('button', { name: /^Aliento/ }));
    fireEvent.click(within(panel()).getByRole('checkbox', { name: /^Aldara/ }));
    fireEvent.click(button('Pedir salvación'));
    await waitFor(() => expect(combat.acts).toHaveLength(1));
    await waitFor(() => expect(status()).toContain('hecho. El resultado está en el chat.'));
  });

  test('makes one up, asks for what is missing, and sends it', async () => {
    const { combat } = await start();
    fireEvent.click(await within(panel()).findByRole('button', { name: 'Salvación a medida…' }));
    expect(within(panel()).getByText('Salvación a medida', { selector: 'legend' })).toBeTruthy();
    fireEvent.submit(panel().querySelector('form') as HTMLFormElement);
    expect(alert()).toBe('Elige la característica de la salvación.');
    choose('Característica', 'dex');
    fireEvent.submit(panel().querySelector('form') as HTMLFormElement);
    expect(alert()).toBe('La CD es un número entero, de 0 a 100.');
    type('CD', '14');
    type(/^Daño/, '3d6');
    fireEvent.submit(panel().querySelector('form') as HTMLFormElement);
    expect(alert()).toBe('Elige el tipo de daño.');
    choose('Tipo de daño', 'fire');
    fireEvent.click(within(panel()).getByRole('checkbox', { name: /^Mitad del daño/ }));
    choose('Condición si falla', 'prone');
    fireEvent.submit(panel().querySelector('form') as HTMLFormElement);
    expect(alert()).toBeUndefined();
    fireEvent.click(within(panel()).getByRole('checkbox', { name: /^Aldara/ }));
    fireEvent.click(button('Pedir salvación'));
    await waitFor(() =>
      expect(combat.acts[0]?.act).toStrictEqual({
        kind: 'save',
        targetIds: [ALDARA],
        source: {
          custom: {
            abilityId: 'dex',
            dc: 14,
            damage: '3d6',
            damageTypeId: 'fire',
            halfOnSuccess: true,
            conditionId: 'prone',
          },
        },
        economy: 'action',
      }),
    );
  });

  test('takes a saving throw with no damage and no condition, and ticks off the half', async () => {
    const { combat } = await start();
    fireEvent.click(await within(panel()).findByRole('button', { name: 'Salvación a medida…' }));
    choose('Característica', 'con');
    type('CD', '10');
    const half = within(panel()).getByRole('checkbox', { name: /^Mitad del daño/ });
    fireEvent.click(half);
    fireEvent.click(half);
    choose('Condición si falla', 'prone');
    choose('Condición si falla', '');
    fireEvent.submit(panel().querySelector('form') as HTMLFormElement);
    fireEvent.click(within(panel()).getByRole('checkbox', { name: /^Aldara/ }));
    fireEvent.click(button('Pedir salvación'));
    await waitFor(() =>
      expect(combat.acts[0]?.act).toMatchObject({
        source: {
          custom: { abilityId: 'con', dc: 10, damage: null, damageTypeId: null, conditionId: null },
        },
      }),
    );
  });

  test('refuses more than twenty creatures, and sends none', async () => {
    const combat = createFakeCombat(orcTurn());
    const world = await tableWorld('gm', [
      { id: A, name: 'La cripta', map: { ...openMap(8, 8), fog: false } },
    ]);
    cleanup();
    const board = (world.fakes.get(A) as NonNullable<ReturnType<TableWorld['fakes']['get']>>).store
      .board;
    const base = board.tokens.find(({ id }) => id === ALDARA);
    for (let n = 0; n < 21; n += 1) {
      if (base) {
        board.tokens.push({
          ...base,
          id: `a0000000-0000-4000-8000-0000000001${String(n).padStart(2, '0')}`,
          label: `Peón ${n}`,
          x: n % 8,
          y: 7,
          ownerId: null,
        });
      }
    }
    combat.views.set('gm', orcTurn());
    renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
      tableEvents: createFakeTableEvents(),
      auth: world.auth,
      campaigns: world.campaignStore.as(USER),
      board: world.gateway,
      seats: world.seats,
      combat,
    });
    await screen.findByRole('application');
    await screen.findByRole('group', { name: 'Tu turno' });
    await orcMenu();
    pick('Salvación…');
    fireEvent.click(await within(panel()).findByRole('button', { name: 'Salvación a medida…' }));
    choose('Característica', 'dex');
    type('CD', '10');
    fireEvent.submit(panel().querySelector('form') as HTMLFormElement);
    const boxes = within(panel()).getAllByRole('checkbox');
    expect(boxes.length).toBeGreaterThan(20);
    for (const one of boxes.slice(0, 21)) fireEvent.click(one);
    fireEvent.click(button('Pedir salvación'));
    expect(alert()).toBe('Como mucho 20 criaturas a la vez.');
    expect(combat.acts).toStrictEqual([]);
    fireEvent.click(boxes[20] as HTMLElement);
    fireEvent.click(button('Pedir salvación'));
    await waitFor(() => expect(combat.acts).toHaveLength(1));
  });

  test('says there is nobody when nobody else is in view', async () => {
    const combat = createFakeCombat(orcTurn());
    const world = await tableWorld('gm', [
      { id: A, name: 'La cripta', map: { ...openMap(8, 8), fog: false } },
    ]);
    cleanup();
    const board = (world.fakes.get(A) as NonNullable<ReturnType<TableWorld['fakes']['get']>>).store
      .board;
    board.tokens = board.tokens.filter(({ id }) => id === ORC);
    combat.views.set('gm', orcTurn());
    renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
      tableEvents: createFakeTableEvents(),
      auth: world.auth,
      campaigns: world.campaignStore.as(USER),
      board: world.gateway,
      seats: world.seats,
      combat,
    });
    await screen.findByRole('application');
    await screen.findByRole('group', { name: 'Tu turno' });
    await openMenuAt(4, 4, 'Ficha de Orco');
    pick('Salvación…');
    fireEvent.click(await within(panel()).findByRole('button', { name: 'Salvación a medida…' }));
    choose('Característica', 'dex');
    type('CD', '10');
    fireEvent.submit(panel().querySelector('form') as HTMLFormElement);
    expect(within(panel()).getByText('No hay criaturas a la vista a las que atacar.')).toBeTruthy();
  });
});

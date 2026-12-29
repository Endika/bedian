import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { HitDiceView } from '../../../src/application/rest/RestGateway';
import type { Services } from '../../../src/application/services';
import { ServicesProvider } from '../../../src/ui/services/ServicesProvider';
import { RestBlock } from '../../../src/ui/table/RestBlock';
import { createFakeGameLog } from '../../fakes/fakeGameLog';
import { createFakeRest, type FakeRest } from '../../fakes/fakeRest';
import { createFakeTableEvents } from '../../fakes/fakeTableEvents';

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const view = (over: Partial<HitDiceView> = {}): HitDiceView => ({
  characterId: 'c1',
  hitPoints: { current: 5, max: 12 },
  dice: [
    { sides: 8, total: 3, left: 2, roll: '1d8+2' },
    { sides: 10, total: 2, left: 0, roll: null },
  ],
  open: true,
  needs: null,
  ...over,
});

function mount(rest: FakeRest, onSpent = vi.fn(), asks = false) {
  const tableEvents = createFakeTableEvents();
  render(
    <ServicesProvider
      services={
        { rest, tableEvents, gameLog: createFakeGameLog().as('ana') } as unknown as Services
      }
    >
      <RestBlock campaignId={CAMPAIGN} characterId="c1" onSpent={onSpent} asks={asks} />
    </ServicesProvider>,
  );
  return { tableEvents, onSpent };
}

const NEEDS = {
  rations: 6,
  waterskins: { full: 1, total: 1 },
  daysWithoutFood: 0,
  hungerLevels: 0,
  thirstLevels: 0,
};

const settle = () => act(async () => {});

describe('asking for a rest from the block', () => {
  test('is offered in a table that an AI runs, beside the hit dice', async () => {
    mount(createFakeRest({ hitDiceOf: { c1: view() } }), vi.fn(), true);
    expect(await screen.findByRole('button', { name: 'Pedir un descanso' })).toBeTruthy();
  });

  test('is not offered by default, nor to whoever may not see the block', async () => {
    mount(createFakeRest({ hitDiceOf: { c1: view() } }));
    await screen.findByRole('heading', { name: 'Descanso' });
    expect(screen.queryByRole('button', { name: 'Pedir un descanso' })).toBeNull();
    cleanup();
    mount(createFakeRest(), vi.fn(), true);
    await settle();
    expect(screen.queryByRole('button', { name: 'Pedir un descanso' })).toBeNull();
  });
});

describe('the block of hit dice of a sheet', () => {
  test('shows nothing to whoever may not see the dice', async () => {
    mount(createFakeRest());
    await settle();
    expect(screen.queryByRole('heading', { name: 'Descanso' })).toBeNull();
  });

  test('counts the dice by size, with no way to spend them while no short rest is open', async () => {
    mount(createFakeRest({ hitDiceOf: { c1: view({ open: false }) } }));
    expect(await screen.findByRole('heading', { name: 'Descanso' })).toBeTruthy();
    expect(screen.getByText('Dados de golpe: 2 de 3 (d8), 0 de 2 (d10)')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  test.each([
    ['folded while there is nothing to do', { open: false }, false],
    ['open during a short rest', { open: true }, true],
    ['open when the table counts food and water', { open: false, needs: NEEDS }, true],
  ])('is %s', async (_, over, shown) => {
    mount(createFakeRest({ hitDiceOf: { c1: view(over) } }));
    const heading = await screen.findByRole('heading', { name: 'Descanso' });
    expect(heading.closest('details')?.open).toBe(shown);
  });

  test('says the food and water of the character when the table counts them', async () => {
    mount(
      createFakeRest({
        hitDiceOf: {
          c1: view({
            needs: {
              rations: 6,
              waterskins: { full: 1, total: 1 },
              daysWithoutFood: 2,
              hungerLevels: 1,
              thirstLevels: 1,
            },
          }),
        },
      }),
    );
    expect(await screen.findByText('Raciones: 6 · Cantimplora llena')).toBeTruthy();
    expect(screen.getByText('Llevas 2 días sin comer.')).toBeTruthy();
    expect(screen.getByText(/de hambre/)).toBeTruthy();
    expect(screen.getByText(/de sed/)).toBeTruthy();
  });

  test('says nothing of food and water when the table does not count them', async () => {
    mount(createFakeRest({ hitDiceOf: { c1: view() } }));
    await screen.findByRole('heading', { name: 'Descanso' });
    expect(screen.queryByText(/Raciones/)).toBeNull();
  });

  test('offers a button for each die that can be spent, with its roll, while the rest is open', async () => {
    mount(createFakeRest({ hitDiceOf: { c1: view() } }));
    expect(await screen.findByRole('button', { name: 'Tirar 1d8+2' })).toBeTruthy();
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });

  test('spends the die, says what it healed and tells the sheet', async () => {
    const rest = createFakeRest({ hitDiceOf: { c1: view() } });
    const { onSpent } = mount(rest);
    fireEvent.click(await screen.findByRole('button', { name: 'Tirar 1d8+2' }));
    expect(await screen.findByText('Dado gastado: se recuperan 6 PG.')).toBeTruthy();
    expect(rest.spends).toStrictEqual([
      { campaignId: CAMPAIGN, characterId: 'c1', requestKey: expect.any(String), sides: 8 },
    ]);
    expect(onSpent).toHaveBeenCalledTimes(1);
  });

  test('does not spend a second die while one is on its way', async () => {
    const rest = createFakeRest({ hitDiceOf: { c1: view() } });
    let release: () => void = () => {};
    const real = rest.spend;
    rest.spend = async (request) => {
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return real(request);
    };
    mount(rest);
    fireEvent.click(await screen.findByRole('button', { name: 'Tirar 1d8+2' }));
    const busy = await screen.findByRole('button', { name: 'Tirando…' });
    fireEvent.click(busy);
    release();
    await screen.findByText('Dado gastado: se recuperan 6 PG.');
    expect(rest.spends).toHaveLength(1);
  });

  test('keeps the key after a failure whose fate is unknown, and takes a new one after a refusal', async () => {
    const rest = createFakeRest({ hitDiceOf: { c1: view() } });
    mount(rest);
    const roll = () => screen.findByRole('button', { name: 'Tirar 1d8+2' });
    rest.spendFailure = 'network';
    fireEvent.click(await roll());
    expect(await screen.findByText('No hay conexión. Inténtalo otra vez.')).toBeTruthy();
    fireEvent.click(await roll());
    await waitFor(() => expect(rest.spends).toHaveLength(2));
    expect(rest.spends[1]?.requestKey).toBe(rest.spends[0]?.requestKey);
    rest.spendFailure = 'cannot_spend';
    fireEvent.click(await roll());
    await waitFor(() => expect(rest.spends).toHaveLength(3));
    expect(await screen.findByText(/No se puede gastar ese dado/)).toBeTruthy();
    fireEvent.click(await roll());
    await waitFor(() => expect(rest.spends).toHaveLength(4));
    expect(rest.spends[3]?.requestKey).not.toBe(rest.spends[2]?.requestKey);
  });

  test('clears what it said once the next die is spent', async () => {
    const rest = createFakeRest({ hitDiceOf: { c1: view() }, spent: { healed: 0 } });
    mount(rest);
    rest.spendFailure = 'forbidden';
    fireEvent.click(await screen.findByRole('button', { name: 'Tirar 1d8+2' }));
    expect(await screen.findByText(/Solo quien juega a este personaje/)).toBeTruthy();
    rest.spendFailure = null;
    fireEvent.click(await screen.findByRole('button', { name: 'Tirar 1d8+2' }));
    expect(await screen.findByText('Dado gastado: los PG ya estaban al máximo.')).toBeTruthy();
    expect(screen.queryByText(/Solo quien juega/)).toBeNull();
  });

  test('is read again when the table says its days moved, and keeps what it knows when the look fails', async () => {
    const rest = createFakeRest({ hitDiceOf: { c1: view({ open: false }) } });
    const { tableEvents } = mount(rest);
    await screen.findByText(/Dados de golpe: 2 de 3/);
    rest.hitDiceOf.c1 = view();
    tableEvents.emit(CAMPAIGN, { kind: 'days' });
    expect(await screen.findByRole('button', { name: 'Tirar 1d8+2' })).toBeTruthy();
    rest.failure = 'network';
    tableEvents.emit(CAMPAIGN, { kind: 'days' });
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(screen.getByRole('button', { name: 'Tirar 1d8+2' })).toBeTruthy();
  });

  test('ignores a look that arrives after a newer one', async () => {
    const rest = createFakeRest({ hitDiceOf: { c1: view({ open: false }) } });
    const real = rest.hitDice;
    const releases: (() => void)[] = [];
    let slow = false;
    rest.hitDice = async (...args) => {
      const answer = await real(...args);
      if (slow) await new Promise<void>((resolve) => releases.push(resolve));
      return answer;
    };
    const { tableEvents } = mount(rest);
    await screen.findByText(/Dados de golpe: 2 de 3/);
    slow = true;
    rest.hitDiceOf.c1 = view();
    tableEvents.emit(CAMPAIGN, { kind: 'days' });
    await waitFor(() => expect(releases).toHaveLength(1));
    slow = false;
    rest.hitDiceOf.c1 = view({ open: false, hitPoints: { current: 9, max: 12 } });
    tableEvents.emit(CAMPAIGN, { kind: 'days' });
    await waitFor(() => expect(rest.hitDiceAsked.length).toBeGreaterThanOrEqual(3));
    await settle();
    releases[0]?.();
    await settle();
    expect(screen.queryByRole('button', { name: 'Tirar 1d8+2' })).toBeNull();
  });
});

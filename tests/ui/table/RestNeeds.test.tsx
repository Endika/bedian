import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type {
  NeedsDiner,
  NeedsPreview,
  RestMember,
} from '../../../src/application/rest/RestGateway';
import type { Services } from '../../../src/application/services';
import { ServicesProvider } from '../../../src/ui/services/ServicesProvider';
import { DayControl } from '../../../src/ui/table/DayControl';
import { createFakeRest, type FakeRest } from '../../fakes/fakeRest';
import { createFakeTableEvents } from '../../fakes/fakeTableEvents';

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const member = (over: Partial<RestMember> = {}): RestMember => ({
  characterId: 'c1',
  name: 'Ana',
  kind: 'rests',
  chosen: true,
  hitPoints: { from: 3, to: 12, max: 12 },
  temporaryHitPoints: null,
  exhaustion: { from: 2, to: 1 },
  dice: null,
  short: null,
  ...over,
});

const diner = (over: Partial<NeedsDiner> = {}): NeedsDiner => ({
  characterId: 'c1',
  food: 'all',
  water: 'all',
  rations: [{ fromId: 'c1', count: 1 }],
  waterskins: 0,
  save: null,
  fate: 'survives',
  exhaustion: { passed: 1, failed: 1 },
  ...over,
});

const counting = (diners: NeedsDiner[], missing = { rations: 0, waterskins: 0 }): NeedsPreview => ({
  mode: 'count',
  foodHere: false,
  waterNear: true,
  missing,
  diners,
});

const table = (needs: NeedsPreview | null, members = [member()]) =>
  createFakeRest({ current: 2, members, needs });

function mount(rest: FakeRest) {
  render(
    <ServicesProvider
      services={{ rest, tableEvents: createFakeTableEvents() } as unknown as Services}
    >
      <DayControl campaignId={CAMPAIGN} isGm />
    </ServicesProvider>,
  );
}

const open = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Descansar' }));
  const dialog = await screen.findByRole('dialog');
  await screen.findByText('Ana');
  return dialog;
};
const box = (name: string) => screen.getByRole('checkbox', { name }) as HTMLInputElement;

describe('a table that does not count food and water', () => {
  test('offers to count them, and says nothing of it when the server does not know', async () => {
    mount(table(null));
    const dialog = await open();
    expect(dialog.textContent).not.toContain('Comida y agua');
  });

  test('says they are not counted, and turns the count on, reading the day again', async () => {
    const rest = table({ mode: 'off' });
    mount(rest);
    const dialog = await open();
    expect(dialog.textContent).toContain('Comida y agua: sin contar');
    rest.needs = counting([diner()]);
    fireEvent.click(screen.getByRole('button', { name: 'Contar comida y agua' }));
    await screen.findByText('Hay comida aquí');
    expect(rest.modes).toStrictEqual(['count']);
    expect(rest.previews).toHaveLength(2);
  });

  test('says why the count could not be turned on', async () => {
    const rest = table({ mode: 'off' });
    rest.needsFailure = 'forbidden';
    mount(rest);
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Contar comida y agua' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Solo quien lleva el máster');
    expect(screen.getByText('Ana')).toBeTruthy();
  });

  test('is not offered in a short rest', async () => {
    const rest = table({ mode: 'off' }, [
      member({ short: { starts: true, dice: [{ sides: 8, total: 3, left: 2 }] } }),
    ]);
    mount(rest);
    const dialog = await open();
    fireEvent.click(screen.getByRole('radio', { name: 'Descanso corto' }));
    expect(dialog.textContent).not.toContain('Comida y agua');
  });
});

describe('a table that counts food and water', () => {
  test('says what each one eats, from whose rations, what is missing and who saves', async () => {
    const rest = table(
      counting(
        [
          diner({
            food: 'little',
            rations: [
              { fromId: 'c1', count: 1 },
              { fromId: 'c2', count: 1 },
            ],
            waterskins: 2,
            save: { abilityId: 'con', dc: 10 },
            exhaustion: { passed: 1, failed: 2 },
          }),
        ],
        { rations: 2, waterskins: 1 },
      ),
      [member(), member({ characterId: 'c2', name: 'Bruno' })],
    );
    mount(rest);
    const dialog = await open();
    expect(dialog.textContent).toContain('1 ración propia, 1 ración de Bruno, 2 cantimploras');
    expect(dialog.textContent).toContain('tira la salvación de Constitución (CD 10)');
    expect(dialog.textContent).toContain('cansancio 2 si falla la salvación');
    expect(dialog.textContent).toContain('Al grupo le faltan 2 raciones y 1 cantimplora llena.');
    expect(screen.queryByText(/morirá/)).toBeNull();
    expect(screen.queryByRole('checkbox', { name: /Entiendo que alguien/ })).toBeNull();
    expect(box('Hay comida aquí').checked).toBe(false);
    expect(box('Hay agua cerca').checked).toBe(true);
  });

  test('leaves the name empty for rations of someone who is not at the rest', async () => {
    mount(table(counting([diner({ rations: [{ fromId: 'ghost', count: 1 }] })])));
    const dialog = await open();
    expect(dialog.textContent).toContain('1 ración de ');
  });

  test('says no lack when nothing is lacking', async () => {
    mount(table(counting([diner()])));
    const dialog = await open();
    expect(dialog.textContent).not.toContain('Al grupo le faltan');
  });

  test('asks again with what the game master says, and sends it with the rest', async () => {
    const rest = table(counting([diner()]));
    mount(rest);
    await open();
    fireEvent.click(box('Hay comida aquí'));
    fireEvent.click(box('Hay agua cerca'));
    await waitFor(() =>
      expect(rest.previewConditions.at(-1)).toMatchObject({
        foodHere: true,
        waterNear: false,
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Terminar el día 2' }));
    await waitFor(() => expect(rest.applied).toHaveLength(1));
    expect(rest.applied[0]).toMatchObject({
      conditions: { foodHere: true, waterNear: false, corrections: {} },
      confirmDeaths: false,
    });
  });

  test('corrects what one got, and takes the correction back', async () => {
    const rest = table(counting([diner()]));
    mount(rest);
    await open();
    expect(screen.queryByLabelText('Comida de Ana')).toBeNull();
    fireEvent.click(
      screen.getByRole('button', { name: 'Cambiar lo que ha comido o bebido cada quien' }),
    );
    expect((screen.getByLabelText('Comida de Ana') as HTMLSelectElement).value).toBe('all');
    expect(screen.queryByRole('button', { name: 'Dejar como estaba' })).toBeNull();
    fireEvent.change(screen.getByLabelText('Comida de Ana'), { target: { value: 'half' } });
    await waitFor(() =>
      expect(rest.previewConditions.at(-1)?.corrections).toStrictEqual({ c1: { food: 'half' } }),
    );
    fireEvent.change(screen.getByLabelText('Agua de Ana'), { target: { value: 'none' } });
    await waitFor(() =>
      expect(rest.previewConditions.at(-1)?.corrections).toStrictEqual({
        c1: { food: 'half', water: 'none' },
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Dejar como estaba' }));
    await waitFor(() => expect(rest.previewConditions.at(-1)?.corrections).toStrictEqual({}));
    expect(screen.queryByRole('button', { name: 'Dejar como estaba' })).toBeNull();
    fireEvent.click(
      screen.getByRole('button', { name: 'Cambiar lo que ha comido o bebido cada quien' }),
    );
    expect(screen.queryByLabelText('Comida de Ana')).toBeNull();
  });

  test('asks only about whoever is not left out', async () => {
    const rest = table(counting([diner()]), [
      member(),
      member({ characterId: 'c2', name: 'Bruno' }),
    ]);
    mount(rest);
    await open();
    fireEvent.click(screen.getByRole('checkbox', { name: /Bruno/ }));
    await waitFor(() => expect(rest.previews.at(-1)).toStrictEqual(['c1']));
  });

  test('does not ask for who is dead or not chosen', async () => {
    const rest = table(counting([diner()]), [
      member(),
      member({ characterId: 'c2', name: 'Bruno' }),
      member({ characterId: 'c3', name: 'Carla', kind: 'out', chosen: false }),
      member({ characterId: 'c4', name: 'Dora', kind: 'refused' }),
    ]);
    mount(rest);
    await open();
    fireEvent.click(screen.getByRole('checkbox', { name: /Bruno/ }));
    await waitFor(() => expect(rest.previews.at(-1)).toStrictEqual(['c1']));
  });

  test('stops counting, reading the day again with nothing of what was said', async () => {
    const rest = table(counting([diner()]));
    mount(rest);
    await open();
    fireEvent.click(box('Hay comida aquí'));
    rest.needs = { mode: 'off' };
    fireEvent.click(screen.getByRole('button', { name: 'Dejar de contar' }));
    await screen.findByText(/sin contar/);
    expect(rest.modes).toStrictEqual(['off']);
    expect(rest.previewConditions.at(-1)).toMatchObject({ foodHere: false, waterNear: true });
  });

  test('keeps what it knew when a later look fails', async () => {
    const rest = table(counting([diner()]));
    mount(rest);
    await open();
    rest.failure = 'network';
    fireEvent.click(box('Hay comida aquí'));
    expect((await screen.findByRole('alert')).textContent).toBeTruthy();
    expect(screen.getByText('Ana')).toBeTruthy();
  });

  test('does not send what it was told when the count is not on', async () => {
    const rest = table({ mode: 'off' });
    mount(rest);
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Terminar el día 2' }));
    await waitFor(() => expect(rest.applied).toHaveLength(1));
    expect(rest.applied[0]).toMatchObject({
      conditions: { foodHere: false, waterNear: true, corrections: {} },
      confirmDeaths: false,
    });
  });
});

describe('a day that could kill', () => {
  const deadly = () =>
    table(
      counting([
        diner({ fate: 'diesIfSaveFails', save: { abilityId: 'con', dc: 15 } }),
        diner({ characterId: 'c2', fate: 'dies' }),
      ]),
      [member(), member({ characterId: 'c2', name: 'Bruno' })],
    );

  test('says who could die, and does not rest until the game master confirms', async () => {
    const rest = deadly();
    mount(rest);
    const dialog = await open();
    expect(dialog.textContent).toContain('Ana morirá si falla la salvación.');
    expect(dialog.textContent).toContain('Bruno morirá.');
    const finish = screen.getByRole('button', { name: 'Terminar el día 2' }) as HTMLButtonElement;
    expect(finish.disabled).toBe(true);
    fireEvent.click(box('Entiendo que alguien puede morir de hambre o de sed, y quiero seguir.'));
    expect(finish.disabled).toBe(false);
    fireEvent.click(finish);
    await waitFor(() => expect(rest.applied).toHaveLength(1));
    expect(rest.applied[0]).toMatchObject({ confirmDeaths: true });
  });

  test('can be taken back, and the confirmation does not count in a short rest', async () => {
    const rest = deadly();
    rest.members = [
      member({ short: { starts: true, dice: [{ sides: 8, total: 3, left: 2 }] } }),
      member({ characterId: 'c2', name: 'Bruno', short: { starts: true, dice: [] } }),
    ];
    mount(rest);
    await open();
    const confirm = 'Entiendo que alguien puede morir de hambre o de sed, y quiero seguir.';
    fireEvent.click(box(confirm));
    fireEvent.click(box(confirm));
    expect(
      (screen.getByRole('button', { name: 'Terminar el día 2' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: 'Descanso corto' }));
    expect(screen.queryByRole('checkbox', { name: confirm })).toBeNull();
    expect(
      (screen.getByRole('button', { name: 'Terminar el descanso corto' }) as HTMLButtonElement)
        .disabled,
    ).toBe(false);
  });

  describe('the confirmation covers only the people it was given for', () => {
    const confirm = 'Entiendo que alguien puede morir de hambre o de sed, y quiero seguir.';
    const finish = () =>
      screen.getByRole('button', { name: 'Terminar el día 2' }) as HTMLButtonElement;
    const sees = async (previews: number) =>
      waitFor(() => expect(rest.previews.length).toBeGreaterThanOrEqual(previews));
    let rest: FakeRest;

    const setUp = async () => {
      rest = deadly();
      mount(rest);
      await open();
      fireEvent.click(box(confirm));
      expect(box(confirm).checked).toBe(true);
    };

    test('asks again when the conditions change who is at risk', async () => {
      await setUp();
      rest.needs = counting([
        diner({ fate: 'diesIfSaveFails', save: { abilityId: 'con', dc: 15 } }),
        diner({ characterId: 'c2', fate: 'survives' }),
      ]);
      fireEvent.click(screen.getByRole('checkbox', { name: 'Hay comida aquí' }));
      await waitFor(() => expect(box(confirm).checked).toBe(false));
      expect(finish().disabled).toBe(true);
    });

    test('keeps it while the same people are at risk', async () => {
      await setUp();
      const before = rest.previews.length;
      fireEvent.click(screen.getByRole('checkbox', { name: 'Hay comida aquí' }));
      await sees(before + 1);
      expect(box(confirm).checked).toBe(true);
      expect(finish().disabled).toBe(false);
    });

    test('asks again when the corrections change who is at risk', async () => {
      await setUp();
      rest.needs = counting([diner(), diner({ characterId: 'c2', fate: 'dies' })]);
      fireEvent.click(
        screen.getByRole('button', { name: 'Cambiar lo que ha comido o bebido cada quien' }),
      );
      fireEvent.change(screen.getByLabelText('Comida de Ana'), { target: { value: 'half' } });
      await waitFor(() => expect(box(confirm).checked).toBe(false));
    });

    test('asks again when the people who rest change, and when the risk comes back', async () => {
      await setUp();
      rest.needs = counting([diner({ characterId: 'c2', fate: 'dies' })]);
      fireEvent.click(screen.getByRole('checkbox', { name: /^Ana/ }));
      await waitFor(() => expect(box(confirm).checked).toBe(false));
      fireEvent.click(box(confirm));
      rest.needs = counting([diner()]);
      fireEvent.click(screen.getByRole('checkbox', { name: 'Hay comida aquí' }));
      await waitFor(() => expect(screen.queryByRole('checkbox', { name: confirm })).toBeNull());
      rest.needs = counting([diner({ characterId: 'c2', fate: 'dies' })]);
      fireEvent.click(screen.getByRole('checkbox', { name: 'Hay agua cerca' }));
      await waitFor(() => expect(box(confirm).checked).toBe(false));
    });
  });

  test('says it when the server refuses', async () => {
    const rest = deadly();
    rest.applyFailure = 'would_die';
    mount(rest);
    await open();
    fireEvent.click(box('Entiendo que alguien puede morir de hambre o de sed, y quiero seguir.'));
    fireEvent.click(screen.getByRole('button', { name: 'Terminar el día 2' }));
    expect((await screen.findByRole('alert')).textContent).toContain('podría morir');
    await act(async () => {});
  });
});

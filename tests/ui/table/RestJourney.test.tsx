import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type {
  JourneyPreview,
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
  short: { starts: true, dice: [{ sides: 8, total: 3, left: 2 }] },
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

const counting = (diners: NeedsDiner[]): NeedsPreview => ({
  mode: 'count',
  foodHere: false,
  waterNear: true,
  missing: { rations: 0, waterskins: 0 },
  diners,
});

const journey = (over: Partial<JourneyPreview> = {}): JourneyPreview => ({
  asked: 3,
  days: 3,
  stop: null,
  rations: [],
  missing: { rations: 0, waterskins: 0, from: null },
  tired: [],
  ...over,
});

function mount(rest: FakeRest) {
  render(
    <ServicesProvider
      services={{ rest, tableEvents: createFakeTableEvents() } as unknown as Services}
    >
      <DayControl campaignId={CAMPAIGN} isGm />
    </ServicesProvider>,
  );
}

const table = (over: Partial<FakeRest> = {}) =>
  createFakeRest({
    current: 2,
    members: [member(), member({ characterId: 'c2', name: 'Bruno' })],
    ...over,
  });

const open = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Descansar' }));
  await screen.findByRole('dialog');
  await screen.findByText('Ana');
};
const journeyPlan = () => fireEvent.click(screen.getByRole('radio', { name: 'Pasar varios días' }));
const daysBox = () => screen.getByRole('spinbutton', { name: 'Días' }) as HTMLInputElement;
const finish = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;
const lastTrip = (rest: FakeRest) => rest.previewTrips.at(-1);

describe('a night, which stays as quick as it was', () => {
  test('is a long rest of one day, with nothing more to choose', async () => {
    const rest = table();
    mount(rest);
    await open();
    expect(screen.queryByRole('spinbutton')).toBeNull();
    expect(screen.queryByRole('checkbox', { name: 'Descansan cada noche' })).toBeNull();
    expect(rest.previewTrips).toStrictEqual([{ kind: 'long', days: 1 }]);
    fireEvent.click(finish('Terminar el día 2'));
    await waitFor(() => expect(rest.applied).toHaveLength(1));
    expect(rest.applied[0]).toMatchObject({ kind: 'long', days: 1, interrupted: false });
  });

  test('offers three things to do, and the journey among them', async () => {
    mount(table());
    await open();
    expect(
      screen
        .getAllByRole('radio')
        .map((radio) => (radio as HTMLInputElement).labels?.[0]?.textContent),
    ).toStrictEqual(['Descanso largo: cierra el día', 'Descanso corto', 'Pasar varios días']);
  });

  test('is not told of journeys by a server that does not know short rests either', async () => {
    mount(table({ members: [member({ short: null })] }));
    await open();
    expect(screen.queryByRole('radio')).toBeNull();
  });
});

describe('a journey', () => {
  test('is three days with a rest each night until the game master says otherwise', async () => {
    const rest = table({ journey: journey() });
    mount(rest);
    await open();
    journeyPlan();
    expect(daysBox().value).toBe('3');
    expect(
      (screen.getByRole('checkbox', { name: 'Descansan cada noche' }) as HTMLInputElement).checked,
    ).toBe(true);
    await waitFor(() => expect(lastTrip(rest)).toStrictEqual({ kind: 'long', days: 3 }));
    expect(screen.getByText('Se cierran 3 días: llegan al día 5.')).toBeTruthy();
    fireEvent.click(finish('Pasar 3 días'));
    await waitFor(() => expect(rest.applied).toHaveLength(1));
    expect(rest.applied[0]).toMatchObject({ kind: 'long', days: 3, interrupted: false });
    expect(rest.current).toBe(5);
  });

  test('is without sleep when the game master says nobody rests', async () => {
    const rest = table({ journey: journey() });
    mount(rest);
    await open();
    journeyPlan();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Descansan cada noche' }));
    await waitFor(() => expect(lastTrip(rest)).toStrictEqual({ kind: 'sleepless', days: 3 }));
    expect(screen.getByText(/sin dormir/)).toBeTruthy();
    expect(screen.queryByText(/espacios de conjuro/)).toBeNull();
    fireEvent.click(finish('Pasar 3 días'));
    await waitFor(() => expect(rest.applied).toHaveLength(1));
    expect(rest.applied[0]).toMatchObject({ kind: 'sleepless', days: 3 });
  });

  test('says of each person that a night without sleep gives nothing back', async () => {
    mount(table({ journey: null }));
    await open();
    journeyPlan();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Descansan cada noche' }));
    await waitFor(() => expect(screen.getAllByText(/no recupera nada/).length).toBeGreaterThan(0));
  });

  test('is one night without sleep when the days are one', async () => {
    const rest = table();
    mount(rest);
    await open();
    journeyPlan();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Descansan cada noche' }));
    fireEvent.input(daysBox(), { target: { value: '1' } });
    await waitFor(() => expect(lastTrip(rest)).toStrictEqual({ kind: 'sleepless', days: 1 }));
    fireEvent.click(finish('Pasar el día 2 sin dormir'));
    await waitFor(() => expect(rest.applied).toHaveLength(1));
    expect(rest.applied[0]).toMatchObject({ kind: 'sleepless', days: 1 });
  });

  test.each(['1', '30'])('takes %s days', async (text) => {
    const rest = table();
    mount(rest);
    await open();
    journeyPlan();
    fireEvent.input(daysBox(), { target: { value: text } });
    await waitFor(() => expect(lastTrip(rest)?.days).toBe(Number(text)));
    expect(finish(Number(text) === 1 ? 'Terminar el día 2' : 'Pasar 30 días').disabled).toBe(false);
    expect(daysBox().getAttribute('aria-invalid')).toBe('false');
  });

  test.each(['', '0', '31', '1.5', 'x', ' '])('does not take "%s" days', async (text) => {
    const rest = table();
    mount(rest);
    await open();
    journeyPlan();
    fireEvent.input(daysBox(), { target: { value: text } });
    expect(daysBox().getAttribute('aria-invalid')).toBe('true');
    const button = screen.getByRole('button', { name: /^(Terminar|Pasar)/ }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    await act(async () => {});
    expect(rest.applied).toStrictEqual([]);
  });

  test('is not interrupted, and a rest that was interrupted is not a journey', async () => {
    const rest = table();
    mount(rest);
    await open();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Los interrumpen' }));
    journeyPlan();
    expect(screen.queryByRole('checkbox', { name: 'Los interrumpen' })).toBeNull();
    fireEvent.click(finish('Pasar 3 días'));
    await waitFor(() => expect(rest.applied).toHaveLength(1));
    expect(rest.applied[0]).toMatchObject({ days: 3, interrupted: false });
  });

  test('goes back to one night when the game master goes back to a rest', async () => {
    const rest = table();
    mount(rest);
    await open();
    journeyPlan();
    fireEvent.click(screen.getByRole('radio', { name: 'Descanso largo: cierra el día' }));
    await waitFor(() => expect(lastTrip(rest)).toStrictEqual({ kind: 'long', days: 1 }));
    expect(screen.queryByRole('spinbutton')).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'Descanso corto' }));
    await waitFor(() => expect(lastTrip(rest)).toStrictEqual({ kind: 'short', days: 1 }));
  });

  test('is asked for those who rest only, when somebody is left out', async () => {
    const rest = table();
    mount(rest);
    await open();
    journeyPlan();
    fireEvent.click(screen.getByRole('checkbox', { name: /^Bruno/ }));
    await waitFor(() => expect(rest.previews.at(-1)).toStrictEqual(['c1']));
  });

  test('tells the total: the days, the rations and whose, what is lacking and who arrives tired', async () => {
    const rest = table({
      journey: journey({
        days: 3,
        rations: [
          { fromId: 'c1', count: 3 },
          { fromId: 'c2', count: 1 },
        ],
        missing: { rations: 2, waterskins: 0, from: 4 },
        tired: [{ characterId: 'c2', exhaustion: 2 }],
      }),
    });
    mount(rest);
    await open();
    journeyPlan();
    expect(await screen.findByText('Se cierran 3 días: llegan al día 5.')).toBeTruthy();
    expect(screen.getByText('Se gastan 4 raciones: 3 de Ana, 1 de Bruno.')).toBeTruthy();
    expect(screen.getByText('Al grupo le faltan 2 raciones desde el día 4.')).toBeTruthy();
    expect(screen.getByText('Llegan con cansancio: Bruno 2.')).toBeTruthy();
  });

  test('says nothing of a journey that was not asked for', async () => {
    mount(table({ journey: journey() }));
    await open();
    expect(screen.queryByText(/Se cierran/)).toBeNull();
  });
});

describe('a journey that stops before somebody could die', () => {
  const stopping = () =>
    table({
      journey: journey({ asked: 5, days: 2, stop: { day: 4, characterIds: ['c2'] } }),
      needs: counting([diner(), diner({ characterId: 'c2' })]),
    });
  const confirm = 'Entiendo que alguien puede morir de hambre o de sed, y quiero seguir.';

  test('says where it stops and who could die, before confirming', async () => {
    mount(stopping());
    await open();
    journeyPlan();
    expect(await screen.findByText('El viaje se para el día 4: Bruno podría morir.')).toBeTruthy();
  });

  test('goes as far as it is safe without anybody accepting a death', async () => {
    const rest = stopping();
    mount(rest);
    await open();
    journeyPlan();
    await screen.findByText(/El viaje se para/);
    const button = finish('Pasar 2 días');
    expect(button.disabled).toBe(false);
    expect((screen.getByRole('checkbox', { name: confirm }) as HTMLInputElement).checked).toBe(
      false,
    );
    fireEvent.click(button);
    await waitFor(() => expect(rest.applied).toHaveLength(1));
    expect(rest.applied[0]).toMatchObject({ days: 2, confirmDeaths: false });
  });

  test('says the day that goes by in the singular when it stops after one', async () => {
    const rest = stopping();
    rest.journey = journey({ asked: 5, days: 1, stop: { day: 3, characterIds: ['c2'] } });
    mount(rest);
    await open();
    journeyPlan();
    await screen.findByText(/El viaje se para/);
    expect(screen.queryByText(/1 días/)).toBeNull();
    fireEvent.click(finish('Pasar 1 día'));
    await waitFor(() => expect(rest.applied).toHaveLength(1));
    expect(rest.applied[0]).toMatchObject({ days: 1, confirmDeaths: false });
  });

  test('goes on for the days asked when the game master accepts the death', async () => {
    const rest = stopping();
    mount(rest);
    await open();
    journeyPlan();
    await screen.findByText(/El viaje se para/);
    const box = screen.getByRole('checkbox', { name: confirm });
    fireEvent.click(box);
    expect(finish('Pasar 3 días').disabled).toBe(false);
    fireEvent.click(box);
    expect(finish('Pasar 2 días').disabled).toBe(false);
    fireEvent.click(box);
    fireEvent.click(finish('Pasar 3 días'));
    await waitFor(() => expect(rest.applied).toHaveLength(1));
    expect(rest.applied[0]).toMatchObject({ days: 3, confirmDeaths: true });
  });

  test('cannot be made until the death is accepted when the very first night is the risk', async () => {
    const rest = stopping();
    rest.journey = journey({ asked: 5, days: 0, stop: { day: 3, characterIds: ['c2'] } });
    mount(rest);
    await open();
    journeyPlan();
    await screen.findByText(/El viaje se para/);
    expect(finish('Pasar 3 días').disabled).toBe(true);
    fireEvent.click(screen.getByRole('checkbox', { name: confirm }));
    expect(finish('Pasar 3 días').disabled).toBe(false);
  });

  test('asks again when the journey changes where it stops', async () => {
    const rest = stopping();
    mount(rest);
    await open();
    journeyPlan();
    await screen.findByText(/El viaje se para/);
    fireEvent.click(screen.getByRole('checkbox', { name: confirm }));
    rest.journey = journey({ asked: 6, days: 3, stop: { day: 5, characterIds: ['c2'] } });
    fireEvent.input(daysBox(), { target: { value: '6' } });
    await screen.findByText('El viaje se para el día 5: Bruno podría morir.');
    expect((screen.getByRole('checkbox', { name: confirm }) as HTMLInputElement).checked).toBe(
      false,
    );
  });

  test('is told by the server when it would be the first night', async () => {
    const rest = stopping();
    rest.applyFailure = 'would_die';
    mount(rest);
    await open();
    journeyPlan();
    await screen.findByText(/El viaje se para/);
    fireEvent.click(screen.getByRole('checkbox', { name: confirm }));
    fireEvent.click(finish('Pasar 3 días'));
    expect((await screen.findByRole('alert')).textContent).toContain('podría morir');
  });
});

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type {
  RestMember,
  SleepDiner,
  SleepPreview,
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
  short: { starts: true, dice: [] },
  ...over,
});

const diner = (over: Partial<SleepDiner> = {}): SleepDiner => ({
  characterId: 'c1',
  save: null,
  fate: 'survives',
  ...over,
});

const asking = (diners: SleepDiner[] = [diner()]): SleepPreview => ({ on: true, diners });

const table = (sleep: SleepPreview | null, members = [member()]) =>
  createFakeRest({ current: 2, members, sleep });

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

describe('a table that does not ask a save for the nights without sleep', () => {
  test('says nothing of it when the server does not know it', async () => {
    mount(table(null));
    const dialog = await open();
    expect(dialog.textContent).not.toContain('Noches sin dormir');
  });

  test('says that it does not, and turns it on, reading the day again', async () => {
    const rest = table({ on: false });
    mount(rest);
    const dialog = await open();
    expect(dialog.textContent).toContain('Noches sin dormir: sin salvación');
    rest.sleep = asking();
    fireEvent.click(screen.getByRole('button', { name: 'Pedir salvación por no dormir' }));
    await screen.findByText(/CD 10 la primera noche seguida/);
    expect(rest.sleeps).toStrictEqual([true]);
    expect(rest.previews).toHaveLength(2);
  });

  test('says why it could not be turned on, and goes on showing the table', async () => {
    const rest = table({ on: false });
    rest.sleepFailure = 'forbidden';
    mount(rest);
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Pedir salvación por no dormir' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Solo quien lleva el máster');
    expect(screen.getByText('Ana')).toBeTruthy();
    expect(rest.previews).toHaveLength(1);
  });

  test('is not offered in a short rest', async () => {
    const rest = table({ on: false }, [
      member({ short: { starts: true, dice: [{ sides: 8, total: 3, left: 2 }] } }),
    ]);
    mount(rest);
    const dialog = await open();
    fireEvent.click(screen.getByRole('radio', { name: 'Descanso corto' }));
    expect(dialog.textContent).not.toContain('Noches sin dormir');
  });
});

describe('a table that asks it', () => {
  test('says the rule, and turns it off, reading the day again', async () => {
    const rest = table(asking());
    mount(rest);
    const dialog = await open();
    expect(dialog.textContent).toContain('CD 10 la primera noche seguida y 5 más');
    rest.sleep = { on: false };
    fireEvent.click(screen.getByRole('button', { name: 'Dejar de pedirla' }));
    await screen.findByText(/Noches sin dormir: sin salvación/);
    expect(rest.sleeps).toStrictEqual([false]);
    expect(rest.previews).toHaveLength(2);
  });

  test('says the save that each character rolls, with its difficulty', async () => {
    const rest = table(asking([diner({ save: { abilityId: 'con', dc: 15 } })]), [member()]);
    mount(rest);
    const dialog = await open();
    expect(dialog.textContent).toContain(
      'tira la salvación de Constitución (CD 15); si la falla, gana un nivel de cansancio',
    );
  });

  test('says nothing of a save for a long rest, which asks none', async () => {
    mount(table(asking()));
    const dialog = await open();
    expect(dialog.textContent).not.toContain('tira la salvación');
  });

  test('says who could die, and does not rest until the game master confirms', async () => {
    const rest = table(asking([diner({ fate: 'diesIfSaveFails' })]));
    mount(rest);
    const dialog = await open();
    expect(dialog.textContent).toContain('Ana morirá si falla la salvación.');
    const finish = screen.getByRole('button', { name: 'Terminar el día 2' }) as HTMLButtonElement;
    expect(finish.disabled).toBe(true);
    fireEvent.click(
      screen.getByRole('checkbox', {
        name: 'Entiendo que alguien puede morir de agotamiento, y quiero seguir.',
      }),
    );
    expect(finish.disabled).toBe(false);
    fireEvent.click(finish);
    await waitFor(() => expect(rest.applied).toHaveLength(1));
    expect(rest.applied[0]).toMatchObject({ confirmDeaths: true });
  });

  test('is not a risk when nobody could die', async () => {
    const rest = table(asking());
    mount(rest);
    await open();
    const finish = screen.getByRole('button', { name: 'Terminar el día 2' }) as HTMLButtonElement;
    expect(finish.disabled).toBe(false);
    expect(screen.queryByRole('checkbox', { name: /morir de agotamiento/ })).toBeNull();
  });
});

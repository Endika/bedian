import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { RestMember } from '../../../src/application/rest/RestGateway';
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
  ...over,
});

function mount(rest: FakeRest, isGm = true) {
  const tableEvents = createFakeTableEvents();
  render(
    <ServicesProvider services={{ rest, tableEvents } as unknown as Services}>
      <DayControl campaignId={CAMPAIGN} isGm={isGm} />
    </ServicesProvider>,
  );
  return { tableEvents };
}

const settle = () => act(async () => {});
const open = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Descansar' }));
  return screen.findByRole('dialog');
};

describe('the day at the table', () => {
  test('shows nothing while the server cannot say it', async () => {
    mount(createFakeRest({ failure: 'unavailable' }));
    await settle();
    expect(screen.queryByText(/Día/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Descansar' })).toBeNull();
  });

  test('says the day to everyone, and the way to rest only to whoever runs the table', async () => {
    mount(createFakeRest({ current: 4 }), false);
    expect(await screen.findByText('Día 4')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Descansar' })).toBeNull();
  });

  test('is read again when the table says it moved', async () => {
    const rest = createFakeRest({ current: 2 });
    const { tableEvents } = mount(rest, false);
    await screen.findByText('Día 2');
    rest.current = 3;
    tableEvents.emit(CAMPAIGN, { kind: 'days' });
    expect(await screen.findByText('Día 3')).toBeTruthy();
  });

  test('keeps the day it knows when a later look fails', async () => {
    const rest = createFakeRest({ current: 2 });
    const { tableEvents } = mount(rest, false);
    await screen.findByText('Día 2');
    rest.failure = 'network';
    tableEvents.emit(CAMPAIGN, { kind: 'days' });
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(screen.getByText('Día 2')).toBeTruthy();
  });
});

describe('the dialog of the rest', () => {
  test('says who recovers what, and the day it ends', async () => {
    mount(
      createFakeRest({
        current: 2,
        members: [member(), member({ characterId: 'c2', name: 'Bruno', kind: 'wakes' })],
      }),
    );
    const dialog = await open();
    await screen.findByText('Ana');
    expect(dialog.textContent).toContain('recupera 9 PG, cansancio 2 → 1');
    expect(dialog.textContent).toContain('se despierta con 1 PG');
    expect(screen.getByRole('button', { name: 'Terminar el día 2' })).toBeTruthy();
    expect(screen.getByText(/espacios de conjuro/)).toBeTruthy();
  });

  test('says why it cannot be made when the server refuses the preview', async () => {
    const rest = createFakeRest();
    mount(rest);
    await settle();
    rest.failure = 'combat_running';
    await open();
    expect(await screen.findByText(/Hay un combate en marcha/)).toBeTruthy();
  });

  test('cannot be made while someone is dying, until they are left out', async () => {
    const rest = createFakeRest({
      members: [member(), member({ characterId: 'c2', name: 'Bruno', kind: 'refused' })],
    });
    mount(rest);
    await open();
    await screen.findByText('Bruno');
    expect(screen.getByText('Primero hay que estabilizar a Bruno.')).toBeTruthy();
    const end = screen.getByRole('button', { name: 'Terminar el día 1' }) as HTMLButtonElement;
    expect(end.disabled).toBe(true);
    fireEvent.click(screen.getByRole('checkbox', { name: /Bruno/ }));
    expect(screen.queryByText(/Primero hay que estabilizar/)).toBeNull();
    expect(end.disabled).toBe(false);
    fireEvent.click(end);
    await waitFor(() => expect(rest.applied).toHaveLength(1));
    expect(rest.applied[0]?.characterIds).toStrictEqual(['c1']);
  });

  test('cannot be made with nobody chosen, and the dead and the unreadable are no choice', async () => {
    const rest = createFakeRest({
      members: [
        member(),
        member({ characterId: 'c2', name: 'Bruno', kind: 'out' }),
        member({ characterId: 'c3', name: 'Cora', kind: 'unreadable', chosen: false }),
      ],
    });
    mount(rest);
    await open();
    await screen.findByText('Bruno');
    expect((screen.getByRole('checkbox', { name: /Bruno/ }) as HTMLInputElement).disabled).toBe(
      true,
    );
    expect((screen.getByRole('checkbox', { name: /Cora/ }) as HTMLInputElement).disabled).toBe(
      true,
    );
    fireEvent.click(screen.getByRole('checkbox', { name: /Ana/ }));
    expect(
      (screen.getByRole('button', { name: 'Terminar el día 1' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    fireEvent.click(screen.getByRole('checkbox', { name: /Ana/ }));
    expect(
      (screen.getByRole('button', { name: 'Terminar el día 1' }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  test('ends the day for everyone, with the day it saw, and shows the new one', async () => {
    const rest = createFakeRest({ current: 2, members: [member()] });
    mount(rest);
    await open();
    await screen.findByText('Ana');
    fireEvent.click(screen.getByRole('button', { name: 'Terminar el día 2' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(rest.applied).toHaveLength(1);
    expect(rest.applied[0]).toMatchObject({ campaignId: CAMPAIGN, day: 2, characterIds: null });
    expect(await screen.findByText('Día 3')).toBeTruthy();
  });

  test('says what went wrong and takes a new key after a refusal, but keeps the key after a failure whose fate is unknown', async () => {
    const rest = createFakeRest({ members: [member()] });
    mount(rest);
    await open();
    await screen.findByText('Ana');
    const end = () => screen.getByRole('button', { name: 'Terminar el día 1' });
    rest.applyFailure = 'network';
    fireEvent.click(end());
    expect(await screen.findByText('No hay conexión. Inténtalo otra vez.')).toBeTruthy();
    fireEvent.click(end());
    await waitFor(() => expect(rest.applied).toHaveLength(2));
    expect(rest.applied[1]?.requestKey).toBe(rest.applied[0]?.requestKey);
    rest.applyFailure = 'day_moved';
    fireEvent.click(end());
    expect(await screen.findByText(/El día ya ha cambiado/)).toBeTruthy();
    fireEvent.click(end());
    await waitFor(() => expect(rest.applied).toHaveLength(4));
    expect(rest.applied[3]?.requestKey).not.toBe(rest.applied[2]?.requestKey);
  });

  test.each(['unknown', 'unavailable'] as const)('keeps the key after %s too', async (failure) => {
    const rest = createFakeRest({ members: [member()] });
    mount(rest);
    await open();
    await screen.findByText('Ana');
    rest.applyFailure = failure;
    fireEvent.click(screen.getByRole('button', { name: 'Terminar el día 1' }));
    await waitFor(() => expect(rest.applied).toHaveLength(1));
    await settle();
    fireEvent.click(screen.getByRole('button', { name: 'Terminar el día 1' }));
    await waitFor(() => expect(rest.applied).toHaveLength(2));
    expect(rest.applied[1]?.requestKey).toBe(rest.applied[0]?.requestKey);
  });

  test('is left with the button, or with Escape, and nothing is made', async () => {
    const rest = createFakeRest({ members: [member()] });
    mount(rest);
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Seguir jugando' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    await open();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(rest.applied).toHaveLength(0);
  });

  test('ignores a preview that arrives after it was closed', async () => {
    const rest = createFakeRest({ members: [member()] });
    let release: () => void = () => {};
    const slow = rest.preview;
    rest.preview = async (...args) => {
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return slow(...args);
    };
    mount(rest);
    await open();
    expect(screen.getByRole('status').textContent).toBe('Preparando el descanso…');
    fireEvent.click(screen.getByRole('button', { name: 'Seguir jugando' }));
    release();
    await settle();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test('does not make the rest twice while one is on its way', async () => {
    const rest = createFakeRest({ members: [member()] });
    let release: () => void = () => {};
    const real = rest.apply;
    rest.apply = async (request) => {
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return real(request);
    };
    mount(rest);
    await open();
    await screen.findByText('Ana');
    const end = screen.getByRole('button', { name: 'Terminar el día 1' });
    fireEvent.click(end);
    await screen.findByRole('button', { name: 'Descansando…' });
    fireEvent.click(screen.getByRole('button', { name: 'Descansando…' }));
    release();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(rest.applied).toHaveLength(1);
  });
});

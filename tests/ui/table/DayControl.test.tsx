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
  short: null,
  ...over,
});

const mayShort = (left = 2): RestMember['short'] => ({
  starts: true,
  dice: [{ sides: 8, total: 3, left }],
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
    expect(dialog.textContent).toContain('Se cierra el día con un descanso largo');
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

describe('the dialog of a short rest', () => {
  const table = () =>
    createFakeRest({
      current: 4,
      members: [
        member({ short: mayShort() }),
        member({
          characterId: 'c2',
          name: 'Bruno',
          kind: 'refused',
          short: { starts: false, dice: [] },
        }),
      ],
    });
  const kind = (name: string) => screen.getByRole('radio', { name }) as HTMLInputElement;

  test('is offered only when the server knows short rests', async () => {
    mount(createFakeRest({ members: [member()] }));
    await open();
    await screen.findByText('Ana');
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByRole('checkbox', { name: 'Los interrumpen' })).toBeNull();
  });

  test('starts as a long rest, and says who may spend hit dice when it is a short one', async () => {
    mount(table());
    const dialog = await open();
    await screen.findByText('Ana');
    expect(kind('Descanso largo: cierra el día').checked).toBe(true);
    expect(screen.getByRole('button', { name: 'Terminar el día 4' })).toBeTruthy();
    fireEvent.click(kind('Descanso corto'));
    expect(kind('Descanso corto').checked).toBe(true);
    expect(dialog.textContent).toContain('podrá gastar dados de golpe: 2 de 3 (d8)');
    expect(dialog.textContent).toContain('está a 0 PG: no puede empezar el descanso');
    expect(dialog.textContent).toContain('Un descanso corto dura una hora');
    expect(screen.queryByText(/espacios de conjuro/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Terminar el descanso corto' })).toBeTruthy();
  });

  test('does not wait for who is dying, who cannot be chosen in it', async () => {
    mount(table());
    await open();
    await screen.findByText('Ana');
    expect(screen.getByText('Primero hay que estabilizar a Bruno.')).toBeTruthy();
    fireEvent.click(kind('Descanso corto'));
    expect(screen.queryByText(/Primero hay que estabilizar/)).toBeNull();
    expect((screen.getByRole('checkbox', { name: /Bruno/ }) as HTMLInputElement).disabled).toBe(
      true,
    );
    expect(
      (screen.getByRole('button', { name: 'Terminar el descanso corto' }) as HTMLButtonElement)
        .disabled,
    ).toBe(false);
  });

  test('makes a short rest that keeps the day', async () => {
    const rest = table();
    mount(rest);
    await open();
    await screen.findByText('Ana');
    fireEvent.click(kind('Descanso corto'));
    fireEvent.click(screen.getByRole('button', { name: 'Terminar el descanso corto' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(rest.applied).toHaveLength(1);
    expect(rest.applied[0]).toMatchObject({
      day: 4,
      kind: 'short',
      interrupted: false,
      characterIds: null,
    });
    expect(await screen.findByText('Día 4')).toBeTruthy();
  });

  test('leaves out who is not chosen, naming the rest', async () => {
    const rest = createFakeRest({
      members: [
        member({ short: mayShort() }),
        member({ characterId: 'c2', name: 'Bruno', short: mayShort() }),
      ],
    });
    mount(rest);
    await open();
    await screen.findByText('Bruno');
    fireEvent.click(kind('Descanso corto'));
    fireEvent.click(screen.getByRole('checkbox', { name: /Bruno/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Terminar el descanso corto' }));
    await waitFor(() => expect(rest.applied).toHaveLength(1));
    expect(rest.applied[0]?.characterIds).toStrictEqual(['c1']);
  });

  test('says when they are interrupted, and a long rest then counts as a short one', async () => {
    const rest = table();
    mount(rest);
    const dialog = await open();
    await screen.findByText('Ana');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Los interrumpen' }));
    expect(dialog.textContent).toContain('Interrumpido, el descanso largo vale como uno corto');
    expect(dialog.textContent).toContain('podrá gastar dados de golpe: 2 de 3 (d8)');
    expect(screen.queryByText(/Primero hay que estabilizar/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Terminar el descanso interrumpido' }));
    await waitFor(() => expect(rest.applied).toHaveLength(1));
    expect(rest.applied[0]).toMatchObject({ kind: 'long', interrupted: true });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await screen.findByText('Día 4')).toBeTruthy();
  });

  test('says that a short rest that is interrupted gives nothing', async () => {
    const rest = table();
    mount(rest);
    const dialog = await open();
    await screen.findByText('Ana');
    fireEvent.click(kind('Descanso corto'));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Los interrumpen' }));
    expect(dialog.textContent).toContain('Un descanso corto interrumpido no da nada.');
    expect(dialog.textContent).toContain('no recibe nada');
    fireEvent.click(screen.getByRole('button', { name: 'Terminar el descanso interrumpido' }));
    await waitFor(() => expect(rest.applied).toHaveLength(1));
    expect(rest.applied[0]).toMatchObject({ kind: 'short', interrupted: true });
  });
});

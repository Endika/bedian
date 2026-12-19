import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { CombatStartDialog } from '../../../src/ui/combat/CombatStartDialog';
import { boardToken } from '../../server/board/boardFixtures';

afterEach(cleanup);

const tokens = [
  boardToken({ id: 'p1', label: 'Aria', side: 'party' }),
  boardToken({ id: 'f1', label: 'Goblin', side: 'foe', ownerId: null, visibleToParty: true }),
  boardToken({ id: 'f2', label: 'Goblin', side: 'foe', ownerId: null, visibleToParty: true }),
  boardToken({ id: 'f3', label: 'Asesino', side: 'foe', ownerId: null, hidden: true }),
];

function open(
  over: Partial<Parameters<typeof CombatStartDialog>[0]> = {},
  keys: string[] = ['key-1', 'key-2'],
) {
  const onStart = vi.fn(async (_request: unknown) => null as string | null);
  const onClose = vi.fn();
  render(
    <CombatStartDialog
      tokens={tokens}
      whole
      onStart={onStart}
      onClose={onClose}
      newKey={() => keys.shift() as string}
      {...over}
    />,
  );
  return { onStart, onClose };
}

const box = (name: string) => screen.getByRole('checkbox', { name }) as HTMLInputElement;
const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Empezar el combate' }));

describe('the dialog to start a combat', () => {
  test('is named, and puts the focus on its title', () => {
    open();
    const dialog = screen.getByRole('dialog', { name: 'Empezar un combate' });
    expect(document.activeElement).toBe(within(dialog).getByRole('heading', { level: 2 }));
    expect(dialog.getAttribute('aria-modal')).toBe('true');
  });

  test('lists the party and the foes in view ticked, and the hidden ones apart and unticked', () => {
    open();
    const groups = screen.getAllByRole('group');
    expect(
      groups.map((group) => within(group).getByText(/./, { selector: 'legend' }).textContent),
    ).toStrictEqual(['El grupo', 'Enemigos y neutrales a la vista', 'Ocultos o fuera de la vista']);
    expect(box('Aria Grupo').checked).toBe(true);
    expect(box('Goblin (1 de 2) Enemigo').checked).toBe(true);
    expect(box('Goblin (2 de 2) Enemigo').checked).toBe(true);
    expect(box('Asesino Enemigo').checked).toBe(false);
    expect(
      within(groups[2] as HTMLElement).getByRole('checkbox', { name: 'Asesino Enemigo' }),
    ).toBeTruthy();
  });

  test('has no group for nobody', () => {
    open({ tokens: [tokens[0] as (typeof tokens)[number], tokens[1] as (typeof tokens)[number]] });
    expect(screen.getAllByRole('group')).toHaveLength(2);
  });

  test('sends the game master who looks as someone else to the view that shows everyone', () => {
    const { onClose } = open({ whole: false });
    expect(screen.getByText(/Mira como Máster/)).toBeTruthy();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Empezar el combate' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('has no such note for the game master looking as the master', () => {
    open();
    expect(screen.queryByText(/Mira como Máster/)).toBeNull();
  });

  test('marks who is surprised only among those that fight', () => {
    open();
    const surprised = (name: string) => box(`Por sorpresa ${name}`);
    expect(surprised('Aria').disabled).toBe(false);
    expect(surprised('Asesino').disabled).toBe(true);
    fireEvent.click(box('Asesino Enemigo'));
    expect(surprised('Asesino').disabled).toBe(false);
    expect(surprised('Aria').checked).toBe(false);
    fireEvent.click(surprised('Aria'));
    expect(surprised('Aria').checked).toBe(true);
    fireEvent.click(box('Aria Grupo'));
    expect(surprised('Aria').checked).toBe(false);
  });

  test('sends the ticked ones, and of the surprised only those that still fight', async () => {
    const { onStart } = open();
    fireEvent.click(box('Por sorpresa Aria'));
    fireEvent.click(box('Por sorpresa Goblin (2 de 2)'));
    fireEvent.click(box('Goblin (2 de 2) Enemigo'));
    fireEvent.click(box('Asesino Enemigo'));
    submit();
    await waitFor(() => expect(onStart).toHaveBeenCalledTimes(1));
    expect(onStart).toHaveBeenCalledWith({
      requestKey: 'key-1',
      tokenIds: ['p1', 'f1', 'f3'],
      surprised: ['p1'],
    });
  });

  test('a ticked box can be unticked again, and so can a surprise', async () => {
    const { onStart } = open();
    fireEvent.click(box('Goblin (1 de 2) Enemigo'));
    fireEvent.click(box('Goblin (1 de 2) Enemigo'));
    fireEvent.click(box('Por sorpresa Aria'));
    fireEvent.click(box('Por sorpresa Aria'));
    submit();
    await waitFor(() => expect(onStart).toHaveBeenCalled());
    expect(onStart).toHaveBeenCalledWith(
      expect.objectContaining({ tokenIds: ['p1', 'f2', 'f1'], surprised: [] }),
    );
  });

  test('says why it was refused, and a retry repeats the same key', async () => {
    const onStart = vi
      .fn<(request: { requestKey: string }) => Promise<string | null>>()
      .mockResolvedValueOnce('No es tu turno.')
      .mockResolvedValue(null);
    open({ onStart });
    submit();
    expect((await screen.findByRole('alert')).textContent).toBe('No es tu turno.');
    submit();
    await waitFor(() => expect(onStart).toHaveBeenCalledTimes(2));
    expect(onStart.mock.calls.map(([request]) => request.requestKey)).toStrictEqual([
      'key-1',
      'key-1',
    ]);
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });

  test('a new opening has a new key', async () => {
    const keys = ['key-1', 'key-2'];
    const first = open({}, keys);
    submit();
    await waitFor(() => expect(first.onStart).toHaveBeenCalled());
    cleanup();
    const second = open({}, keys);
    submit();
    await waitFor(() => expect(second.onStart).toHaveBeenCalled());
    expect(second.onStart).toHaveBeenCalledWith(expect.objectContaining({ requestKey: 'key-2' }));
  });

  test('is one request at a time, and says it is starting', async () => {
    let release: (value: string | null) => void = () => {};
    const onStart = vi.fn(
      () =>
        new Promise<string | null>((resolve) => {
          release = resolve;
        }),
    );
    open({ onStart });
    submit();
    const button = await screen.findByRole('button', { name: 'Empezando…' });
    expect(button.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(button);
    expect(onStart).toHaveBeenCalledTimes(1);
    release(null);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Empezar el combate' })).toBeTruthy(),
    );
  });

  test('closes with the button or with Escape, and sends nothing', () => {
    const { onStart, onClose } = open();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'a' });
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(onStart).not.toHaveBeenCalled();
  });
});

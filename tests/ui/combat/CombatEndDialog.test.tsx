import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { CombatEndDialog } from '../../../src/ui/combat/CombatEndDialog';

afterEach(cleanup);

function open(onEnd = vi.fn(async () => null as string | null)) {
  const onClose = vi.fn();
  render(<CombatEndDialog onEnd={onEnd} onClose={onClose} />);
  return { onEnd, onClose };
}

describe('the confirmation to end a combat', () => {
  test('asks, and the safe answer has the focus', () => {
    open();
    const dialog = screen.getByRole('alertdialog', { name: '¿Terminar el combate?' });
    expect(dialog.getAttribute('aria-describedby')).toBe('combat-end-body');
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Seguir con el combate' }),
    );
  });

  test('ends the combat only when it is confirmed', async () => {
    const { onEnd, onClose } = open();
    fireEvent.click(screen.getByRole('button', { name: 'Seguir con el combate' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onEnd).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Sí, terminar el combate' }));
    await waitFor(() => expect(onEnd).toHaveBeenCalledTimes(1));
  });

  test('Escape keeps the combat; other keys do nothing', () => {
    const { onEnd, onClose } = open();
    fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Enter' });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onEnd).not.toHaveBeenCalled();
  });

  test('says what went wrong and lets the person try again', async () => {
    const onEnd = vi
      .fn<() => Promise<string | null>>()
      .mockResolvedValueOnce('Solo quien lleva el máster puede hacerlo.')
      .mockResolvedValue(null);
    open(onEnd);
    fireEvent.click(screen.getByRole('button', { name: 'Sí, terminar el combate' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Solo quien lleva el máster puede hacerlo.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Sí, terminar el combate' }));
    await waitFor(() => expect(onEnd).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });

  test('is one request at a time', async () => {
    let release: (value: string | null) => void = () => {};
    const onEnd = vi.fn(
      () =>
        new Promise<string | null>((resolve) => {
          release = resolve;
        }),
    );
    open(onEnd);
    fireEvent.click(screen.getByRole('button', { name: 'Sí, terminar el combate' }));
    const busy = await screen.findByRole('button', { name: 'Terminando…' });
    expect((busy as HTMLButtonElement).disabled).toBe(true);
    expect(onEnd).toHaveBeenCalledTimes(1);
    release(null);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Sí, terminar el combate' })).toBeTruthy(),
    );
  });
});

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { ConfirmDialog } from '../../../../src/ui/pages/characters/ConfirmDialog';

afterEach(cleanup);

function setup(props: { busy?: boolean; error?: string | null } = {}) {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  const view = render(
    <div>
      <button type="button">Antes</button>
      <ConfirmDialog
        id="q"
        title="¿Seguro?"
        body="Esto no se deshace."
        confirmLabel="Sí"
        cancelLabel="No"
        busy={props.busy ?? false}
        error={props.error ?? null}
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    </div>,
  );
  return { onConfirm, onCancel, view };
}

describe('the confirmation dialog', () => {
  test('is a modal alert dialog named and described by its title and body', () => {
    setup();
    const dialog = screen.getByRole('alertdialog', { name: '¿Seguro?' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.getAttribute('aria-describedby')).toBe('q-body');
    expect(document.getElementById('q-body')?.textContent).toBe('Esto no se deshace.');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('focus starts on the safe answer', () => {
    setup();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'No' }));
  });

  test('the buttons answer, and the confirming one rests while busy', () => {
    const { onConfirm, onCancel } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Sí' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'No' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    cleanup();
    setup({ busy: true });
    expect((screen.getByRole('button', { name: 'Sí' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'No' }) as HTMLButtonElement).disabled).toBe(false);
  });

  test('an error is announced', () => {
    setup({ error: 'No prende.' });
    expect(screen.getByRole('alert').textContent).toBe('No prende.');
  });

  test('Escape cancels, any other key does nothing', () => {
    const { onCancel } = setup();
    const dialog = screen.getByRole('alertdialog');
    fireEvent.keyDown(dialog, { key: 'a' });
    expect(onCancel).not.toHaveBeenCalled();
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  test('any other key on the last control leaves the focus there', () => {
    setup();
    const yes = screen.getByRole('button', { name: 'Sí' });
    yes.focus();
    expect(fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Enter' })).toBe(true);
    expect(document.activeElement).toBe(yes);
  });

  test('Tab stays inside, from the last to the first and back', () => {
    setup();
    const dialog = screen.getByRole('alertdialog');
    const no = screen.getByRole('button', { name: 'No' });
    const yes = screen.getByRole('button', { name: 'Sí' });
    yes.focus();
    expect(fireEvent.keyDown(dialog, { key: 'Tab' })).toBe(false);
    expect(document.activeElement).toBe(no);
    expect(fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true })).toBe(false);
    expect(document.activeElement).toBe(yes);
  });

  test('Tab in the middle is left to the browser', () => {
    setup();
    const dialog = screen.getByRole('alertdialog');
    expect(fireEvent.keyDown(dialog, { key: 'Tab' })).toBe(true);
    screen.getByRole('button', { name: 'Sí' }).focus();
    expect(fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true })).toBe(true);
  });

  test('a disabled button is skipped when closing the loop', () => {
    setup({ busy: true });
    const dialog = screen.getByRole('alertdialog');
    const no = screen.getByRole('button', { name: 'No' });
    no.focus();
    expect(fireEvent.keyDown(dialog, { key: 'Tab' })).toBe(false);
    expect(document.activeElement).toBe(no);
  });

  test('focus goes back to where it was when the dialog closes', async () => {
    const before = document.createElement('button');
    document.body.append(before);
    before.focus();
    const { view } = setup();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'No' }));
    view.unmount();
    await waitFor(() => expect(document.activeElement).toBe(before));
    before.remove();
  });

  test('when nothing held focus before, closing leaves focus alone', async () => {
    const active = vi.spyOn(document, 'activeElement', 'get').mockReturnValue(null);
    const { view } = setup();
    await waitFor(() => expect(active).toHaveBeenCalled());
    view.unmount();
    await new Promise((resolve) => setTimeout(resolve, 50));
    active.mockRestore();
    expect(document.activeElement).toBe(document.body);
  });
});

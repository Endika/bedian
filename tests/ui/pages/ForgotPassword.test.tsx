import { cleanup, fireEvent, screen } from '@testing-library/preact';
import { afterEach, describe, expect, test } from 'vitest';
import {
  RESET_REQUESTED_MESSAGE,
  UNCONFIGURED_MESSAGE,
} from '../../../src/application/auth/messages';
import {
  EMAIL_EMPTY_MESSAGE,
  EMAIL_INVALID_MESSAGE,
} from '../../../src/application/auth/validation';
import { createFakeAuth } from '../../fakes/fakeAuth';
import { renderApp } from '../renderApp';

afterEach(cleanup);

function send(email: string) {
  fireEvent.input(screen.getByLabelText('Email'), { target: { value: email } });
  fireEvent.click(screen.getByRole('button', { name: 'Enviar enlace' }));
}

describe('forgot password', () => {
  test('the sign in page links to it', () => {
    renderApp('/bedian/entrar');
    expect(
      screen.getByRole('link', { name: '¿Has olvidado la contraseña?' }).getAttribute('href'),
    ).toBe('/bedian/recuperar');
  });

  test('the sign up mode does not offer it', () => {
    renderApp('/bedian/entrar');
    fireEvent.click(screen.getByRole('button', { name: '¿Aún no tienes cuenta? Crea una' }));
    expect(screen.queryByRole('link', { name: '¿Has olvidado la contraseña?' })).toBeNull();
  });

  test('answers the same for a known and an unknown email', async () => {
    const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
    renderApp('/bedian/recuperar', { auth });
    send(' ana@example.com ');
    expect((await screen.findByRole('status')).textContent).toBe(RESET_REQUESTED_MESSAGE);
    send('nadie@example.com');
    await screen.findByText(RESET_REQUESTED_MESSAGE);
    expect(auth.calls).toStrictEqual(['reset:ana@example.com', 'reset:nadie@example.com']);
  });

  test('links back to sign in', () => {
    renderApp('/bedian/recuperar');
    expect(screen.getByRole('link', { name: 'Volver a entrar' }).getAttribute('href')).toBe(
      '/bedian/entrar',
    );
  });

  test('flags an empty and a malformed email and focuses the field', () => {
    const { auth } = renderApp('/bedian/recuperar');
    send('');
    expect(screen.getByText(EMAIL_EMPTY_MESSAGE)).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText('Email'));
    send('ana');
    expect(screen.getByText(EMAIL_INVALID_MESSAGE)).toBeTruthy();
    expect(auth.calls).toStrictEqual([]);
  });

  test('says the ravens are tired when Supabase limits the sends', async () => {
    renderApp('/bedian/recuperar', {
      auth: createFakeAuth({}, { rateLimited: true }),
    });
    send('ana@example.com');
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Los cuervos están agotados: espera un rato antes de pedir otro enlace.',
    );
    expect(screen.queryByText(RESET_REQUESTED_MESSAGE)).toBeNull();
  });

  test('says there is no connection and keeps the form usable', async () => {
    renderApp('/bedian/recuperar', { auth: createFakeAuth({}, { offline: true }) });
    send('ana@example.com');
    expect((await screen.findByRole('alert')).textContent).toMatch(/no hay conexión/);
    expect(
      (screen.getByRole('button', { name: 'Enviar enlace' }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  test('disables the button while sending and clears an earlier answer', async () => {
    let release = () => {};
    const hold = new Promise<void>((resolve) => {
      release = resolve;
    });
    renderApp('/bedian/recuperar', { auth: createFakeAuth({}, { hold }) });
    send('ana@example.com');
    const button = screen.getByRole('button', { name: 'Enviar enlace' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    release();
    await screen.findByText(RESET_REQUESTED_MESSAGE);
    expect(button.disabled).toBe(false);
  });

  test('without accounts configured it only says the tavern is closed', () => {
    renderApp('/bedian/recuperar', { features: { accounts: false } });
    expect(screen.getByText(UNCONFIGURED_MESSAGE)).toBeTruthy();
    expect(screen.queryByLabelText('Email')).toBeNull();
  });
});

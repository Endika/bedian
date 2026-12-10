import { cleanup, fireEvent, screen, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, test } from 'vitest';
import { UNCONFIGURED_MESSAGE } from '../../../src/application/auth/messages';
import {
  PASSWORD_MISMATCH_MESSAGE,
  PASSWORD_SHORT_MESSAGE,
} from '../../../src/application/auth/validation';
import { createFakeAuth } from '../../fakes/fakeAuth';
import { renderApp } from '../renderApp';

afterEach(cleanup);

const EXPIRED = 'Este pergamino ha caducado: pide otro enlace.';

function fill(password: string, confirmation: string) {
  fireEvent.input(screen.getByLabelText('Nueva contraseña'), { target: { value: password } });
  fireEvent.input(screen.getByLabelText('Repite la contraseña'), {
    target: { value: confirmation },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));
}

async function recovered() {
  const auth = createFakeAuth({ 'ana@example.com': 'old-secret1' });
  await auth.signIn('ana@example.com', 'old-secret1');
  renderApp('/bedian/restablecer', { auth });
  return auth;
}

describe('reset password', () => {
  test('without a recovery session the link is expired and offers another', () => {
    renderApp('/bedian/restablecer');
    expect(screen.getByText(/Este pergamino ha caducado/).textContent).toContain(EXPIRED);
    expect(screen.getByRole('link', { name: 'Pedir otro enlace' }).getAttribute('href')).toBe(
      '/bedian/recuperar',
    );
    expect(screen.queryByLabelText('Nueva contraseña')).toBeNull();
  });

  test('shows only the heading until the session is known', () => {
    const auth = { ...createFakeAuth({}), onSessionChange: () => () => {} };
    renderApp('/bedian/restablecer', { auth: auth as never });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Elegir contraseña');
    expect(screen.queryByText(/caducado/)).toBeNull();
  });

  test('saves the new password, signs in and confirms', async () => {
    const auth = await recovered();
    fill('new-secret1', 'new-secret1');
    expect(
      (await screen.findByText(/Contraseña cambiada\./)).closest('[role=status]'),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ir a tu cuenta' }).getAttribute('href')).toBe(
      '/bedian/cuenta',
    );
    expect(auth.passwordOf('ana@example.com')).toBe('new-secret1');
    expect(auth.current()?.email).toBe('ana@example.com');
    expect(screen.queryByText(EXPIRED)).toBeNull();
  });

  test('validates length and confirmation and focuses the first error', async () => {
    const auth = await recovered();
    fill('short', 'short');
    expect(screen.getByText(PASSWORD_SHORT_MESSAGE)).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText('Nueva contraseña'));
    fill('new-secret1', 'new-secret2');
    expect(screen.getByText(PASSWORD_MISMATCH_MESSAGE)).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText('Repite la contraseña'));
    expect(auth.calls).toStrictEqual(['signIn:ana@example.com']);
  });

  test('refuses the same password with a clear message and keeps the form', async () => {
    await recovered();
    fill('old-secret1', 'old-secret1');
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Esa ya era tu contraseña: elige una distinta.',
    );
    expect(screen.getByLabelText('Nueva contraseña')).toBeTruthy();
  });

  test('a session lost while saving turns into the expired state', async () => {
    const auth = await recovered();
    const original = auth.updatePassword;
    auth.updatePassword = async () => ({ ok: false, error: 'session_expired' });
    fill('new-secret1', 'new-secret1');
    await screen.findByText(/Este pergamino ha caducado/);
    auth.updatePassword = original;
  });

  test('other failures stay on the form', async () => {
    const auth = await recovered();
    auth.updatePassword = async () => ({ ok: false, error: 'network' });
    fill('new-secret1', 'new-secret1');
    expect((await screen.findByRole('alert')).textContent).toMatch(/no hay conexión/);
    expect(screen.queryByText(/caducado/)).toBeNull();
  });

  test('a session that arrives after the page loaded reveals the form', async () => {
    const auth = createFakeAuth({ 'ana@example.com': 'old-secret1' });
    renderApp('/bedian/restablecer', { auth });
    expect(screen.queryByLabelText('Nueva contraseña')).toBeNull();
    await auth.signIn('ana@example.com', 'old-secret1');
    await waitFor(() => expect(screen.getByLabelText('Nueva contraseña')).toBeTruthy());
  });

  test('without accounts configured it only says the tavern is closed', () => {
    renderApp('/bedian/restablecer', { features: { accounts: false } });
    expect(screen.getByText(UNCONFIGURED_MESSAGE)).toBeTruthy();
  });
});

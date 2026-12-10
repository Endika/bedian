import { cleanup, fireEvent, screen, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, test } from 'vitest';
import {
  CONFIRMATION_SENT_MESSAGE,
  GOOGLE_FAILED_MESSAGE,
  UNCONFIGURED_MESSAGE,
} from '../../../src/application/auth/messages';
import { createFakeAuth } from '../../fakes/fakeAuth';
import { renderApp } from '../renderApp';

afterEach(cleanup);

const USERS = { 'ana@example.com': 'secret123' };

function fill(email: string, password: string) {
  fireEvent.input(screen.getByLabelText('Email'), { target: { value: email } });
  fireEvent.input(screen.getByLabelText('Contraseña'), { target: { value: password } });
}

function submit(name = 'Entrar') {
  fireEvent.click(screen.getByRole('button', { name }));
}

function openSignIn(setup: Parameters<typeof renderApp>[1] = {}) {
  return renderApp('/bedian/entrar', setup);
}

describe('sign in errors', () => {
  test('shows a Spanish message on wrong password and keeps the form usable', async () => {
    openSignIn();
    fill('ana@example.com', 'wrong-password');
    submit();
    expect((await screen.findByRole('alert')).textContent).toBe(
      'La puerta no se abre: email o contraseña incorrectos.',
    );
    const button = screen.getByRole('button', { name: 'Entrar' }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('ana@example.com');
  });

  test('shows a message when the email is not confirmed', async () => {
    openSignIn({ auth: createFakeAuth(USERS, { unconfirmed: ['ana@example.com'] }) });
    fill('ana@example.com', 'secret123');
    submit();
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Aún no has cruzado el umbral: confirma tu email antes de entrar (revisa tu correo).',
    );
  });

  test('an unconfirmed account with a wrong password still says incorrect credentials', async () => {
    openSignIn({ auth: createFakeAuth(USERS, { unconfirmed: ['ana@example.com'] }) });
    fill('ana@example.com', 'wrong-password');
    submit();
    expect((await screen.findByRole('alert')).textContent).toContain(
      'email o contraseña incorrectos',
    );
  });

  test('shows a message on network failure', async () => {
    openSignIn({ auth: createFakeAuth(USERS, { offline: true }) });
    fill('ana@example.com', 'secret123');
    submit();
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Los cuervos mensajeros no llegan: no hay conexión. Inténtalo de nuevo.',
    );
  });

  test('clears the previous error on the next attempt', async () => {
    const { auth } = openSignIn();
    fill('ana@example.com', 'wrong-password');
    submit();
    await screen.findByText(/La puerta no se abre/);
    fill('ana@example.com', 'secret123');
    submit();
    await waitFor(() => expect(auth.current()?.email).toBe('ana@example.com'));
    expect(screen.queryByText(/La puerta no se abre/)).toBeNull();
  });
});

describe('validation', () => {
  test('flags an empty email and a short password without calling the gateway', () => {
    const { auth } = openSignIn();
    fill('', '1234567');
    submit();
    const email = screen.getByLabelText('Email');
    const password = screen.getByLabelText('Contraseña');
    expect(email.getAttribute('aria-invalid')).toBe('true');
    expect(password.getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(email.getAttribute('aria-describedby') ?? '')?.textContent).toBe(
      'El mapa está en blanco: escribe tu email.',
    );
    expect(
      document.getElementById(password.getAttribute('aria-describedby') ?? '')?.textContent,
    ).toBe('La cerradura pide más llaves: la contraseña necesita al menos 8 caracteres.');
    expect(auth.calls).toStrictEqual([]);
    expect(document.activeElement).toBe(email);
  });

  test('focuses the password when only the password is invalid', () => {
    openSignIn();
    fill('ana@example.com', '123');
    submit();
    expect(document.activeElement).toBe(screen.getByLabelText('Contraseña'));
  });

  test('valid fields carry no error markup', () => {
    openSignIn();
    const email = screen.getByLabelText('Email');
    expect(email.hasAttribute('aria-invalid')).toBe(false);
    expect(email.hasAttribute('aria-describedby')).toBe(false);
  });

  test('the errors disappear once the fields are valid', async () => {
    const { auth } = openSignIn();
    fill('', '');
    submit();
    fill('ana@example.com', 'secret123');
    submit();
    await waitFor(() => expect(auth.current()).not.toBeNull());
    expect(auth.calls).toStrictEqual(['signIn:ana@example.com']);
  });

  test('sends the email without surrounding spaces', async () => {
    const { auth } = openSignIn();
    fill('  ana@example.com ', 'secret123');
    submit();
    await waitFor(() => expect(auth.calls).toStrictEqual(['signIn:ana@example.com']));
  });
});

describe('pending state', () => {
  test('disables the button while waiting and enables it afterwards', async () => {
    let release = () => {};
    const hold = new Promise<void>((resolve) => {
      release = resolve;
    });
    openSignIn({ auth: createFakeAuth(USERS, { hold }) });
    fill('ana@example.com', 'wrong-password');
    submit();
    const button = (await screen.findByRole('button', { name: 'Entrar' })) as HTMLButtonElement;
    await waitFor(() => expect(button.disabled).toBe(true));
    release();
    await waitFor(() => expect(button.disabled).toBe(false));
  });
});

describe('google', () => {
  test('is hidden when not configured', () => {
    openSignIn();
    expect(screen.queryByRole('button', { name: 'Entrar con Google' })).toBeNull();
  });

  test('starts the flow when configured', () => {
    const { auth } = openSignIn({ features: { googleSignIn: true } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar con Google' }));
    expect(auth.calls).toStrictEqual(['google']);
  });

  test('explains when the flow cannot start', async () => {
    openSignIn({
      features: { googleSignIn: true },
      auth: createFakeAuth(USERS, { googleFails: true }),
    });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar con Google' }));
    expect((await screen.findByRole('alert')).textContent).toBe(GOOGLE_FAILED_MESSAGE);
  });
});

describe('sign up', () => {
  function openSignUp(setup: Parameters<typeof renderApp>[1] = {}) {
    const rendered = openSignIn(setup);
    fireEvent.click(screen.getByRole('button', { name: '¿Aún no tienes cuenta? Crea una' }));
    return rendered;
  }

  test('shows the privacy notice with a link and no pre-ticked box', () => {
    openSignUp();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Crear cuenta');
    expect(screen.getByText(/Al crear la cuenta aceptas la/).textContent).toBe(
      'Al crear la cuenta aceptas la política de privacidad.',
    );
    expect(screen.getByRole('link', { name: 'política de privacidad' }).getAttribute('href')).toBe(
      '/bedian/privacidad',
    );
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.getByLabelText('Contraseña').getAttribute('autocomplete')).toBe('new-password');
  });

  test('asks to confirm the email after registering', async () => {
    const { auth } = openSignUp();
    fill('nueva@example.com', 'secret123');
    submit('Crear cuenta');
    expect((await screen.findByRole('status')).textContent).toBe(CONFIRMATION_SENT_MESSAGE);
    expect(auth.calls).toStrictEqual(['signUp:nueva@example.com']);
  });

  test('answers the same for an email that is already registered, without signing in', async () => {
    const auth = createFakeAuth(USERS, { autoConfirm: true });
    openSignUp({ auth });
    fill('ana@example.com', 'another-secret');
    submit('Crear cuenta');
    expect((await screen.findByRole('status')).textContent).toBe(CONFIRMATION_SENT_MESSAGE);
    expect(screen.queryByRole('alert')?.textContent).toBe('');
    expect(auth.current()).toBeNull();
  });

  test('enters directly when no confirmation is needed', async () => {
    openSignUp({ auth: createFakeAuth(USERS, { autoConfirm: true }) });
    fill('nueva@example.com', 'secret123');
    submit('Crear cuenta');
    expect(await screen.findByText(/Ya has entrado como nueva@example.com/)).toBeTruthy();
  });

  test('shows the network message when registering fails', async () => {
    openSignUp({ auth: createFakeAuth(USERS, { offline: true }) });
    fill('nueva@example.com', 'secret123');
    submit('Crear cuenta');
    expect((await screen.findByRole('alert')).textContent).toContain('no hay conexión');
  });

  test('going back to sign in clears errors and notices', async () => {
    openSignUp();
    fill('nueva@example.com', 'secret123');
    submit('Crear cuenta');
    await screen.findByText(CONFIRMATION_SENT_MESSAGE);
    fireEvent.click(screen.getByRole('button', { name: '¿Ya tienes cuenta? Entra' }));
    expect(screen.queryByText(CONFIRMATION_SENT_MESSAGE)).toBeNull();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Entrar');
    expect(screen.getByLabelText('Contraseña').getAttribute('autocomplete')).toBe(
      'current-password',
    );
    expect(screen.queryByText(/Al crear la cuenta/)).toBeNull();
  });

  test('switching modes clears field errors', () => {
    openSignUp();
    submit('Crear cuenta');
    expect(screen.getByLabelText('Email').getAttribute('aria-invalid')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: '¿Ya tienes cuenta? Entra' }));
    expect(screen.getByLabelText('Email').hasAttribute('aria-invalid')).toBe(false);
  });
});

describe('session and configuration', () => {
  test('a signed in person sees a link to the account', async () => {
    const auth = createFakeAuth(USERS);
    await auth.signIn('ana@example.com', 'secret123');
    openSignIn({ auth });
    expect(screen.getByText(/Ya has entrado como ana@example.com/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ir a tu cuenta' }).getAttribute('href')).toBe(
      '/bedian/cuenta',
    );
    expect(screen.queryByLabelText('Email')).toBeNull();
  });

  test('when accounts are not configured it only shows the closed tavern message', () => {
    openSignIn({ features: { accounts: false, googleSignIn: true } });
    expect(screen.getByText(UNCONFIGURED_MESSAGE)).toBeTruthy();
    expect(screen.queryByLabelText('Email')).toBeNull();
    expect(screen.getAllByRole('button').length).toBe(1);
    expect(screen.queryByRole('button', { name: 'Entrar con Google' })).toBeNull();
    expect(screen.queryByText(/cuervos mensajeros/)).toBeNull();
  });

  test('says nothing about configuration when accounts work', () => {
    openSignIn();
    expect(screen.queryByText(UNCONFIGURED_MESSAGE)).toBeNull();
  });
});

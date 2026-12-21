import { cleanup, fireEvent, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { HUMAN_CHECK_FAILED_MESSAGE } from '../../../src/application/auth/messages';
import type { Turnstile, TurnstileOptions } from '../../../src/ui/auth/turnstile';
import { createFakeAuth } from '../../fakes/fakeAuth';
import { renderApp } from '../renderApp';

const loader = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock('../../../src/ui/auth/turnstile', async (original) => ({
  ...(await original<typeof import('../../../src/ui/auth/turnstile')>()),
  loadTurnstile: loader.load,
}));

let options: TurnstileOptions;
const api = { render: vi.fn(), reset: vi.fn(), remove: vi.fn() } satisfies Turnstile;

beforeEach(() => {
  vi.stubEnv('VITE_TURNSTILE_SITE_KEY', '0xKEY');
  api.render.mockImplementation((_el: HTMLElement, given: TurnstileOptions) => {
    options = given;
    return 'w1';
  });
  loader.load.mockResolvedValue(api);
  window.turnstile = api;
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
  delete window.turnstile;
});

const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;
const solve = async (token: string) => {
  await waitFor(() => expect(api.render).toHaveBeenCalled());
  options.callback(token);
};

describe('sign in with the human check', () => {
  test('renders with the site key, waits for a token, sends it and resets the widget', async () => {
    const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
    renderApp('/bedian/entrar', { auth });
    await waitFor(() => expect(api.render).toHaveBeenCalled());
    expect(options.sitekey).toBe('0xKEY');
    expect(button('Entrar').disabled).toBe(true);

    options.callback('tok-1');
    await waitFor(() => expect(button('Entrar').disabled).toBe(false));
    fireEvent.input(screen.getByLabelText('Email'), { target: { value: 'ana@example.com' } });
    fireEvent.input(screen.getByLabelText('Contraseña'), { target: { value: 'wrong-pass' } });
    fireEvent.click(button('Entrar'));
    await waitFor(() => expect(api.reset).toHaveBeenCalledWith('w1'));
    expect(auth.tokens).toStrictEqual(['tok-1']);
    await waitFor(() => expect(button('Entrar').disabled).toBe(true));
  });

  test('disables submit again when the token expires', async () => {
    renderApp('/bedian/entrar');
    await solve('tok');
    await waitFor(() => expect(button('Entrar').disabled).toBe(false));
    options['expired-callback']();
    await waitFor(() => expect(button('Entrar').disabled).toBe(true));
  });

  test('shows the Spanish error when the check fails, and clears it on success', async () => {
    renderApp('/bedian/entrar');
    await waitFor(() => expect(api.render).toHaveBeenCalled());
    options['error-callback']();
    expect((await screen.findByText(HUMAN_CHECK_FAILED_MESSAGE)).textContent).toBeTruthy();
    options.callback('tok');
    await waitFor(() => expect(screen.queryByText(HUMAN_CHECK_FAILED_MESSAGE)).toBeNull());
  });

  test('shows the error when the script cannot load', async () => {
    loader.load.mockRejectedValue(new Error('blocked'));
    renderApp('/bedian/entrar');
    expect(await screen.findByText(HUMAN_CHECK_FAILED_MESSAGE)).toBeTruthy();
  });

  test('sends the token on sign up', async () => {
    const auth = createFakeAuth({});
    renderApp('/bedian/entrar', { auth });
    fireEvent.click(button('¿Aún no tienes cuenta? Crea una'));
    await solve('tok-up');
    fireEvent.input(screen.getByLabelText('Email'), { target: { value: 'new@example.com' } });
    fireEvent.input(screen.getByLabelText('Contraseña'), { target: { value: 'secret123' } });
    await waitFor(() => expect(button('Crear cuenta').disabled).toBe(false));
    fireEvent.click(button('Crear cuenta'));
    await waitFor(() => expect(auth.tokens).toStrictEqual(['tok-up']));
  });

  test('removes the widget when leaving the page', async () => {
    const { view } = renderApp('/bedian/entrar');
    await waitFor(() => expect(api.render).toHaveBeenCalled());
    view.unmount();
    expect(api.remove).toHaveBeenCalledWith('w1');
  });

  test('does not render when the page goes away before the script loads', async () => {
    let release: (value: Turnstile) => void = () => {};
    loader.load.mockReturnValue(new Promise<Turnstile>((resolve) => (release = resolve)));
    renderApp('/bedian/entrar').view.unmount();
    release(api);
    await Promise.resolve();
    expect(api.render).not.toHaveBeenCalled();
  });
});

describe('forgot password with the human check', () => {
  test('needs a token and sends it', async () => {
    const auth = createFakeAuth({});
    renderApp('/bedian/recuperar', { auth });
    expect(button('Enviar enlace').disabled).toBe(true);
    await solve('tok-reset');
    await waitFor(() => expect(button('Enviar enlace').disabled).toBe(false));
    fireEvent.input(screen.getByLabelText('Email'), { target: { value: 'ana@example.com' } });
    fireEvent.click(button('Enviar enlace'));
    await waitFor(() => expect(auth.tokens).toStrictEqual(['tok-reset']));
    expect(api.reset).toHaveBeenCalledWith('w1');
  });
});

describe('without a site key', () => {
  test('nothing is loaded and no token is sent', async () => {
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', '');
    const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
    renderApp('/bedian/entrar', { auth });
    expect(button('Entrar').disabled).toBe(false);
    fireEvent.input(screen.getByLabelText('Email'), { target: { value: 'ana@example.com' } });
    fireEvent.input(screen.getByLabelText('Contraseña'), { target: { value: 'secret123' } });
    fireEvent.click(button('Entrar'));
    await waitFor(() => expect(auth.tokens).toStrictEqual([undefined]));
    expect(loader.load).not.toHaveBeenCalled();
    expect(api.reset).not.toHaveBeenCalled();
  });
});

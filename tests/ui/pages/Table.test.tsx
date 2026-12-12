import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { UNCONFIGURED_MESSAGE } from '../../../src/application/auth/messages';
import type { CampaignAccess } from '../../../src/application/campaign/CampaignAccess';
import type { DiceGateway } from '../../../src/application/dice/DiceGateway';
import { createFakeAccount } from '../../fakes/fakeAccount';
import { createFakeAuth } from '../../fakes/fakeAuth';
import { createFakeCampaignStore } from '../../fakes/fakeCampaigns';
import { createFakeDiceStore } from '../../fakes/fakeDice';
import { isLocked } from '../dice/fixtures';
import { renderApp } from '../renderApp';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const USER = 'user-ana@example.com';

async function seat() {
  const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
  await auth.signIn('ana@example.com', 'secret123');
  const campaignStore = createFakeCampaignStore();
  const campaigns = campaignStore.as(USER);
  const sandbox = await campaigns.ensureSandbox('srd-5.2');
  if (!sandbox.ok) throw new Error('no sandbox');
  const diceStore = createFakeDiceStore();
  diceStore.rolls.addMember(sandbox.value.id, USER, 'gm');
  return {
    auth,
    campaigns,
    campaignStore,
    diceStore,
    dice: diceStore.as(USER),
    id: sandbox.value.id,
  };
}

function reduceMotion() {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} })),
  );
}

describe('access', () => {
  test('without accounts configured only the closed tavern message shows', async () => {
    renderApp('/bedian/mesa', { features: { accounts: false } });
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Mesa');
    expect(screen.getByText(UNCONFIGURED_MESSAGE)).toBeTruthy();
    expect(screen.queryByText('Bandeja de dados')).toBeNull();
  });

  test('shows only the heading until the session is known', async () => {
    const auth = { ...createFakeAuth({}), onSessionChange: () => () => {} };
    renderApp('/bedian/mesa', { auth: auth as never });
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Mesa');
    expect(screen.queryByRole('link', { name: 'entra primero' })).toBeNull();
    expect(screen.queryByText('Bandeja de dados')).toBeNull();
  });

  test('a signed out visit is sent to sign in', async () => {
    renderApp('/bedian/mesa');
    const link = await screen.findByRole('link', { name: 'entra primero' });
    expect(link.getAttribute('href')).toBe('/bedian/entrar');
    expect(link.parentElement?.textContent).toBe(
      'La puerta está cerrada: entra primero para sentarte a la mesa.',
    );
    expect(screen.queryByText('Bandeja de dados')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Mesa' })).toBeNull();
  });

  test('signed in, the navigation has the table and marks it as current', async () => {
    const { auth, campaigns } = await seat();
    renderApp('/bedian/mesa', { auth, campaigns });
    const nav = screen.getByRole('navigation', { name: 'Principal' });
    const link = await within(nav).findByRole('link', { name: 'Mesa' });
    expect(link.getAttribute('href')).toBe('/bedian/mesa');
    expect(link.getAttribute('aria-current')).toBe('page');
  });
});

describe('the sandbox', () => {
  test('is prepared first, and the tray opens once the campaign is known', async () => {
    const { auth, campaigns, campaignStore } = await seat();
    renderApp('/bedian/mesa', { auth, campaigns });
    expect(await screen.findByText('Preparando la mesa…')).toBeTruthy();
    expect(await screen.findByRole('heading', { level: 2, name: 'Bandeja de dados' })).toBeTruthy();
    expect(campaignStore.calls.filter((c) => c === `ensureSandbox:${USER}`).length).toBeGreaterThan(
      1,
    );
  });

  test('shows the lead of the page', async () => {
    const { auth, campaigns } = await seat();
    renderApp('/bedian/mesa', { auth, campaigns });
    expect(
      await screen.findByText(
        'Tira los dados y deja constancia: cada tirada la decide el servidor, no el dado de la pantalla.',
      ),
    ).toBeTruthy();
  });

  test('does not touch the page if it was left before the campaign came', async () => {
    const { auth } = await seat();
    let answer: (value: Awaited<ReturnType<CampaignAccess['ensureSandbox']>>) => void = () => {};
    const campaigns: CampaignAccess = {
      ensureSandbox: () => new Promise((resolve) => (answer = resolve)),
      exportAll: async () => ({ ok: false, error: 'unknown' }),
    };
    const { view } = renderApp('/bedian/mesa', { auth, campaigns });
    await screen.findByText('Preparando la mesa…');
    act(() => view.unmount());
    answer({ ok: false, error: 'network' });
    await Promise.resolve();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test.each([
    ['too_many', /La estantería de campañas está llena/],
    ['network', /Los cuervos mensajeros no llegan/],
  ] as const)('a failure (%s) is told in an alert and shows no tray', async (error, message) => {
    const { auth } = await seat();
    const campaigns: CampaignAccess = {
      ensureSandbox: async () => ({ ok: false, error }),
      exportAll: async () => ({ ok: false, error }),
    };
    renderApp('/bedian/mesa', { auth, campaigns });
    expect((await screen.findByRole('alert')).textContent).toMatch(message);
    expect(screen.queryByText('Bandeja de dados')).toBeNull();
  });
});

describe('a roll at the table', () => {
  test('shakes while waiting, shows the die, then writes the card in the log', async () => {
    reduceMotion();
    const { auth, campaigns, diceStore, id } = await seat();
    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    const real = diceStore.as(USER);
    const dice: DiceGateway = {
      roll: async (request) => {
        await held;
        return real.roll(request);
      },
      reveal: real.reveal,
      readSecret: real.readSecret,
      exportMine: real.exportMine,
      exportSecretsMine: real.exportSecretsMine,
    };
    renderApp('/bedian/mesa', { auth, campaigns, dice });
    fireEvent.input(await screen.findByLabelText('¿Para qué es?'), { target: { value: 'Ataque' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tirar un d8' }));
    await waitFor(() =>
      expect(document.querySelector('.flat-die')?.getAttribute('data-waiting')).toBe('true'),
    );
    expect(document.querySelector('.flat-die-sides')?.textContent).toBe('d8');
    expect(screen.queryByText('Aún no ha rodado ningún dado en esta sesión.')).toBeTruthy();
    for (const button of screen.getAllByRole('button')) {
      if (button.closest('.dice-tray')) expect(isLocked(button)).toBe(true);
    }
    release();
    await waitFor(() => expect(document.querySelector('.flat-die-value')?.textContent).toBe('2'));
    const log = screen.getByRole('log', { name: 'Tiradas' });
    await waitFor(() => expect(within(log).getByText('Ataque')).toBeTruthy());
    expect(within(log).getByText('ana')).toBeTruthy();
    expect(log.querySelector('.roll-card-total')?.textContent).toBe('Total: 2');
    expect(diceStore.rolls.rows[0]?.campaign_id).toBe(id);
    expect(screen.queryByText('Aún no ha rodado ningún dado en esta sesión.')).toBeNull();
    await waitFor(() =>
      expect(isLocked(screen.getByRole('button', { name: 'Tirar' }))).toBe(false),
    );
  });

  test('does not show the result in the log before the die has landed', async () => {
    reduceMotion();
    const { auth, campaigns, dice } = await seat();
    renderApp('/bedian/mesa', { auth, campaigns, dice });
    fireEvent.click(await screen.findByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() => expect(document.querySelector('.flat-die-value')?.textContent).toBe('2'));
    expect(document.querySelector('.roll-card')).toBeNull();
    await waitFor(() => expect(document.querySelector('.roll-card')).not.toBeNull());
  });

  test('keeps the newest roll first in the log', async () => {
    reduceMotion();
    const { auth, campaigns, dice } = await seat();
    renderApp('/bedian/mesa', { auth, campaigns, dice });
    for (const label of ['Tirar un d6', 'Tirar un d20']) {
      fireEvent.click(await screen.findByRole('button', { name: label }));
      await waitFor(() =>
        expect(isLocked(screen.getByRole('button', { name: 'Tirar un d6' }))).toBe(false),
      );
    }
    const specs = [...document.querySelectorAll('.roll-card code')].map((n) => n.textContent);
    expect(specs).toEqual(['1d20', '1d6']);
  });

  test('says "Tú" when the profile has no name yet', async () => {
    reduceMotion();
    const { auth, campaigns, dice } = await seat();
    const account = createFakeAccount({ failWith: 'network' });
    renderApp('/bedian/mesa', { auth, campaigns, dice, account });
    fireEvent.click(await screen.findByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() =>
      expect(document.querySelector('.roll-card-head strong')?.textContent).toBe('Tú'),
    );
  });

  test('a failed roll tells why, clears the die and lets the person try again', async () => {
    reduceMotion();
    const { auth, campaigns, diceStore } = await seat();
    const dice: DiceGateway = {
      ...diceStore.as(USER),
      roll: async () => ({ ok: false, error: 'rate_limited' }),
    };
    renderApp('/bedian/mesa', { auth, campaigns, dice });
    fireEvent.click(await screen.findByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe(
        'Has agitado el cubilete demasiado deprisa: espera un momento antes de volver a tirar.',
      ),
    );
    expect(screen.getByText('La mesa espera tu tirada.')).toBeTruthy();
    expect(isLocked(screen.getByRole('button', { name: 'Tirar' }))).toBe(false);
    expect(document.querySelector('.roll-card')).toBeNull();
  });

  test('the same roll without WebGL (jsdom) lands on the flat die', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { auth, campaigns, dice } = await seat();
    renderApp('/bedian/mesa', { auth, campaigns, dice });
    fireEvent.click(await screen.findByRole('button', { name: 'Tirar un d20' }));
    await waitFor(() => expect(document.querySelector('.roll-card')).not.toBeNull(), {
      timeout: 5000,
    });
    expect(document.querySelector('canvas')).toBeNull();
    expect(document.querySelector('.flat-die-sides')?.textContent).toBe('d20');
  });
});

describe('a hidden roll at the table', () => {
  const choose = async (label: string, die = 'Tirar un d6') => {
    fireEvent.click(await screen.findByRole('radio', { name: label }));
    fireEvent.click(screen.getByRole('button', { name: die }));
  };

  test('is never thrown on the stage: the roller gets a card with the secret, an «Oculta» badge and the seal', async () => {
    reduceMotion();
    const { auth, campaigns, dice, diceStore } = await seat();
    renderApp('/bedian/mesa', { auth, campaigns, dice });
    await choose('Para el máster');
    const log = screen.getByRole('log', { name: 'Tiradas' });
    await waitFor(() => expect(log.querySelector('.roll-card')).not.toBeNull());
    expect(document.querySelector('.flat-die-value')).toBeNull();
    expect(log.querySelector('.roll-card-total')?.textContent).toBe('Total: 2');
    expect([...log.querySelectorAll('.roll-badge')].map((n) => n.textContent?.trim())).toContain(
      'Oculta',
    );
    expect(diceStore.rolls.rows[0]?.total).toBeNull();
    expect(isLocked(screen.getByRole('button', { name: 'Tirar' }))).toBe(false);
    await waitFor(() =>
      expect(log.querySelector('.roll-seal')?.getAttribute('data-seal')).toBe('verified'),
    );
  });

  test('a roll for oneself has no «Revelar» button, a gm roll has', async () => {
    reduceMotion();
    const { auth, campaigns, dice } = await seat();
    renderApp('/bedian/mesa', { auth, campaigns, dice });
    await choose('Solo para mí');
    await waitFor(() => expect(document.querySelector('.roll-card')).not.toBeNull());
    expect(screen.queryByRole('button', { name: /Revelar/ })).toBeNull();
    await waitFor(() =>
      expect(isLocked(screen.getByRole('button', { name: 'Tirar un d6' }))).toBe(false),
    );
    await choose('Para el máster', 'Tirar un d8');
    await waitFor(() => expect(screen.getByRole('button', { name: /Revelar/ })).toBeTruthy());
    expect(screen.getAllByRole('button', { name: /Revelar/ })).toHaveLength(1);
  });

  test('is revealed with the button: the card keeps its seal, loses «Oculta» and shows the public result', async () => {
    reduceMotion();
    const { auth, campaigns, dice, diceStore } = await seat();
    renderApp('/bedian/mesa', { auth, campaigns, dice });
    await choose('Para el máster');
    fireEvent.click(await screen.findByRole('button', { name: /Revelar/ }));
    await waitFor(() => expect(diceStore.rolls.rows[0]?.total).toBe(2));
    await waitFor(() => expect(screen.queryByRole('button', { name: /Revelar/ })).toBeNull());
    const card = document.querySelector('.roll-card') as Element;
    expect(card.querySelector('.roll-card-total')?.textContent).toBe('Total: 2');
    expect(
      [...card.querySelectorAll('.roll-badge')].map((n) => n.textContent?.trim()),
    ).not.toContain('Oculta');
    await waitFor(() =>
      expect(card.querySelector('.roll-seal')?.textContent).toContain('Sellada y comprobada'),
    );
    expect(document.querySelector('.form-error')).toBeNull();
  });

  test('revealing one roll leaves the other cards as they were', async () => {
    reduceMotion();
    const { auth, campaigns, dice } = await seat();
    renderApp('/bedian/mesa', { auth, campaigns, dice });
    await choose('Para el máster');
    await waitFor(() => expect(document.querySelectorAll('.roll-card')).toHaveLength(1));
    await waitFor(() =>
      expect(isLocked(screen.getByRole('button', { name: 'Tirar un d6' }))).toBe(false),
    );
    fireEvent.click(screen.getByRole('radio', { name: 'Pública' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() => expect(document.querySelectorAll('.roll-card')).toHaveLength(2));
    fireEvent.click(screen.getByRole('button', { name: /Revelar/ }));
    await waitFor(() => expect(screen.queryByRole('button', { name: /Revelar/ })).toBeNull());
    expect(document.querySelectorAll('.roll-card')).toHaveLength(2);
    expect(document.querySelectorAll('.roll-seal')).toHaveLength(1);
  });

  test('a reveal that fails says why and leaves the card sealed', async () => {
    reduceMotion();
    const { auth, campaigns, diceStore } = await seat();
    const dice: DiceGateway = {
      ...diceStore.as(USER),
      reveal: async () => ({ ok: false, error: 'forbidden' }),
    };
    renderApp('/bedian/mesa', { auth, campaigns, dice });
    await choose('Para el máster');
    fireEvent.click(await screen.findByRole('button', { name: /Revelar/ }));
    await waitFor(() =>
      expect(document.querySelector('.form-error')?.textContent).toMatch(/Ese secreto no es tuyo/),
    );
    expect(document.querySelector('.form-error')?.getAttribute('role')).toBe('alert');
    expect(screen.getByRole('button', { name: /Revelar/ })).toBeTruthy();
  });

  test('a secret that cannot be read leaves a sealed card with no result', async () => {
    reduceMotion();
    const { auth, campaigns, diceStore } = await seat();
    const dice: DiceGateway = {
      ...diceStore.as(USER),
      readSecret: async () => ({ ok: false, error: 'network' }),
    };
    renderApp('/bedian/mesa', { auth, campaigns, dice });
    await choose('Solo para mí');
    await waitFor(() => expect(document.querySelector('.roll-card')).not.toBeNull());
    expect(document.querySelector('.roll-card')?.textContent).toContain('Tirada oculta');
    expect(document.querySelector('.roll-card-total')).toBeNull();
  });

  test('a roll with nothing to read leaves a sealed card too', async () => {
    reduceMotion();
    const { auth, campaigns, diceStore } = await seat();
    const dice: DiceGateway = {
      ...diceStore.as(USER),
      readSecret: async () => ({ ok: true, value: null }),
    };
    renderApp('/bedian/mesa', { auth, campaigns, dice });
    await choose('Solo para mí');
    await waitFor(() => expect(document.querySelector('.roll-card')).not.toBeNull());
    expect(document.querySelector('.roll-card')?.textContent).toContain('Tirada oculta');
  });
});

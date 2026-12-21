import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

type Loader = typeof import('../../../src/ui/auth/turnstile');

async function freshLoader(): Promise<Loader> {
  vi.resetModules();
  return import('../../../src/ui/auth/turnstile');
}

const scripts = () => document.head.querySelectorAll('script[src*="challenges.cloudflare.com"]');

beforeEach(() => {
  document.head.innerHTML = '';
});

afterEach(() => {
  delete window.turnstile;
  vi.unstubAllEnvs();
});

describe('turnstileSiteKey', () => {
  test('is the configured key, or undefined when empty', async () => {
    const { turnstileSiteKey } = await freshLoader();
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', '0xKEY');
    expect(turnstileSiteKey()).toBe('0xKEY');
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', '');
    expect(turnstileSiteKey()).toBeUndefined();
  });
});

describe('loadTurnstile', () => {
  test('injects the explicit-render script once and resolves with the global', async () => {
    const { loadTurnstile } = await freshLoader();
    const first = loadTurnstile();
    expect(loadTurnstile()).toBe(first);
    const [script] = scripts();
    expect(script?.getAttribute('src')).toBe(
      'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit',
    );
    const api = { render: vi.fn(), reset: vi.fn(), remove: vi.fn() };
    window.turnstile = api;
    script?.dispatchEvent(new Event('load'));
    expect(await first).toBe(api);
    expect(scripts()).toHaveLength(1);
  });

  test('rejects when the script is blocked and tries again next time', async () => {
    const { loadTurnstile } = await freshLoader();
    const first = loadTurnstile();
    scripts()[0]?.dispatchEvent(new Event('error'));
    await expect(first).rejects.toThrow('blocked');
    const second = loadTurnstile();
    expect(second).not.toBe(first);
    expect(scripts()).toHaveLength(2);
    second.catch(() => {});
  });

  test('rejects when the script loads without the global', async () => {
    const { loadTurnstile } = await freshLoader();
    const pending = loadTurnstile();
    scripts()[0]?.dispatchEvent(new Event('load'));
    await expect(pending).rejects.toThrow('empty');
  });
});

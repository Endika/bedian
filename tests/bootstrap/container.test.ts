import { expect, test, vi } from 'vitest';
import { createServices } from '../../src/bootstrap/container';

const ORIGIN = 'https://endika.github.io';
const CONFIGURED = { VITE_SUPABASE_URL: 'http://localhost:54321', VITE_SUPABASE_ANON_KEY: 'key' };

test('without variables the services are unavailable and say so', async () => {
  const services = createServices({}, ORIGIN);
  expect(services.features).toStrictEqual({ accounts: false, googleSignIn: false });
  expect(await services.auth.signIn('a', 'b')).toStrictEqual({ ok: false, error: 'network' });
});

test('google sign-in stays off without the supabase variables', () => {
  expect(createServices({ VITE_GOOGLE_AUTH: '1' }, ORIGIN).features.googleSignIn).toBe(false);
});

test('a missing url or a missing key counts as unconfigured', () => {
  expect(createServices({ VITE_SUPABASE_URL: 'http://x' }, ORIGIN).features.accounts).toBe(false);
  expect(createServices({ VITE_SUPABASE_ANON_KEY: 'k' }, ORIGIN).features.accounts).toBe(false);
  expect(
    createServices({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: 'k' }, ORIGIN).features
      .accounts,
  ).toBe(false);
  expect(
    createServices({ VITE_SUPABASE_URL: 'http://x', VITE_SUPABASE_ANON_KEY: '' }, ORIGIN).features
      .accounts,
  ).toBe(false);
});

test('with the variables the accounts are available', () => {
  expect(createServices(CONFIGURED, ORIGIN).features).toStrictEqual({
    accounts: true,
    googleSignIn: false,
  });
});

test('google sign-in turns on only with the value 1', () => {
  expect(
    createServices({ ...CONFIGURED, VITE_GOOGLE_AUTH: '1' }, ORIGIN).features.googleSignIn,
  ).toBe(true);
  expect(
    createServices({ ...CONFIGURED, VITE_GOOGLE_AUTH: '0' }, ORIGIN).features.googleSignIn,
  ).toBe(false);
  expect(
    createServices({ ...CONFIGURED, VITE_GOOGLE_AUTH: '' }, ORIGIN).features.googleSignIn,
  ).toBe(false);
});

test('the supabase auth gateway is wired to the real client', () => {
  const { auth } = createServices(CONFIGURED, ORIGIN);
  const seen: unknown[] = [];
  const stop = auth.onSessionChange((s) => seen.push(s));
  expect(typeof stop).toBe('function');
  stop();
});

test('the characters are unavailable without the variables', async () => {
  const { characters } = createServices({}, ORIGIN);
  expect(await characters.list()).toStrictEqual({ ok: false, error: 'network' });
});

test('the characters are wired to the real client when configured', async () => {
  vi.stubGlobal('fetch', async () => new Response('[]', { status: 200 }));
  const { characters } = createServices(CONFIGURED, ORIGIN);
  expect(await characters.list()).toStrictEqual({
    ok: true,
    value: { characters: [], unreadableIds: [] },
  });
  vi.unstubAllGlobals();
});

test('the compendium reads the SRD content whether or not the accounts are configured', async () => {
  for (const env of [{}, CONFIGURED]) {
    const { compendium } = createServices(env, ORIGIN);
    expect(compendium.counts().spells).toBe(339);
    expect((await compendium.feats()).length).toBe(17);
  }
});

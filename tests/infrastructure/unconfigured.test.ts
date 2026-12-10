import { expect, test } from 'vitest';
import {
  createUnconfiguredAccount,
  createUnconfiguredAuth,
} from '../../src/infrastructure/unconfigured';

test('the auth adapter answers network and reports no session', async () => {
  const auth = createUnconfiguredAuth();
  const network = { ok: false, error: 'network' };
  expect(await auth.signIn('a', 'b')).toStrictEqual(network);
  expect(await auth.signUp('a', 'b')).toStrictEqual(network);
  await expect(auth.signInWithGoogle()).resolves.toBeUndefined();
  await expect(auth.signOut()).resolves.toBeUndefined();
  expect(await auth.requestPasswordReset('a')).toStrictEqual(network);
  expect(await auth.updatePassword('b')).toStrictEqual(network);

  const seen: unknown[] = [];
  const stop = auth.onSessionChange((s) => seen.push(s));
  expect(seen).toStrictEqual([null]);
  expect(stop()).toBeUndefined();
});

test('the account adapter answers network to everything', async () => {
  const account = createUnconfiguredAccount();
  const network = { ok: false, error: 'network' };
  expect(await account.getProfile('u')).toStrictEqual(network);
  expect(await account.updateDisplayName('u', 'n')).toStrictEqual(network);
  expect(await account.deleteOwnAccount()).toStrictEqual(network);
  expect(await account.exportOwnData()).toStrictEqual(network);
});

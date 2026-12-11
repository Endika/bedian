import { describe, expect, test } from 'vitest';
import { type AuthApi, createAuthenticator } from '../../src/server/auth';

const answering = (reply: Awaited<ReturnType<AuthApi['getUser']>>) => {
  const asked: string[] = [];
  const authenticate = createAuthenticator({
    async getUser(jwt) {
      asked.push(jwt);
      return reply;
    },
  });
  return { authenticate, asked };
};

describe('the authenticator', () => {
  test('gives the id of the person the token belongs to', async () => {
    const { authenticate, asked } = answering({ data: { user: { id: 'ana' } }, error: null });
    expect(await authenticate('a.b.c')).toBe('ana');
    expect(asked).toStrictEqual(['a.b.c']);
  });

  test('gives null when there is no user', async () => {
    expect(await answering({ data: { user: null }, error: null }).authenticate('a.b.c')).toBeNull();
  });

  test.each([400, 401, 403, 499])(
    'gives null when Auth refuses the token with %i',
    async (status) => {
      expect(
        await answering({ data: { user: null }, error: { status } }).authenticate('x'),
      ).toBeNull();
    },
  );

  test.each([[500], [502], [399], [undefined]])(
    'throws when Auth cannot answer (%s)',
    async (status) => {
      const error = status === undefined ? {} : { status };
      await expect(answering({ data: { user: null }, error }).authenticate('x')).rejects.toThrow(
        'auth unavailable',
      );
    },
  );
});

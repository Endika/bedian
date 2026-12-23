import { describe, expect, test } from 'vitest';
import { readFunctionEnv } from '../../src/server/env';

const from = (values: Record<string, string>) => (name: string) => values[name];
const base = {
  SUPABASE_URL: 'https://x.supabase.co',
  SUPABASE_ANON_KEY: 'anon',
  SUPABASE_SERVICE_ROLE_KEY: 'service',
};

describe('the environment of the function', () => {
  test('is read as it comes, with the web origin by default', () => {
    expect(readFunctionEnv(from(base))).toStrictEqual({
      url: 'https://x.supabase.co',
      anonKey: 'anon',
      serviceRoleKey: 'service',
      allowedOrigin: 'https://endika.github.io',
    });
  });

  test('takes the origin from ALLOWED_ORIGIN', () => {
    const env = readFunctionEnv(from({ ...base, ALLOWED_ORIGIN: 'https://example.org' }));
    expect(env.allowedOrigin).toBe('https://example.org');
  });

  test('takes the anon key from the first publishable key when there is no anon key', () => {
    const { SUPABASE_ANON_KEY: _, ...rest } = base;
    for (const keys of ['{"default":"pub-1","other":"pub-2"}', '["pub-1","pub-2"]']) {
      expect(readFunctionEnv(from({ ...rest, SUPABASE_PUBLISHABLE_KEYS: keys })).anonKey).toBe(
        'pub-1',
      );
    }
  });

  test.each(['[1]'])('fails when there is no anon key and the publishable keys are %j', (keys) => {
    const { SUPABASE_ANON_KEY: _, ...rest } = base;
    expect(() => readFunctionEnv(from({ ...rest, SUPABASE_PUBLISHABLE_KEYS: keys }))).toThrow(
      'missing function configuration',
    );
  });
});

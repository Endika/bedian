import { describe, expect, test } from 'vitest';
import { readR2Env } from '../../../src/server/assets/env';

const full: Record<string, string> = {
  R2_ACCESS_KEY_ID: 'key-id-value',
  R2_SECRET_ACCESS_KEY: 'secret-value',
  R2_ACCOUNT_ID: 'account-value',
  R2_BUCKET: 'bucket-value',
};

describe('readR2Env', () => {
  test('reads the four secrets', () => {
    expect(readR2Env((name) => full[name])).toStrictEqual({
      accessKeyId: 'key-id-value',
      secretAccessKey: 'secret-value',
      accountId: 'account-value',
      bucket: 'bucket-value',
    });
  });

  test.each(Object.keys(full))('without %s it fails naming only that variable', (missing) => {
    const get = (name: string) => (name === missing ? undefined : full[name]);
    expect(() => readR2Env(get)).toThrow(new Error(`missing ${missing}`));
  });

  test('an empty value is a missing one, and the message holds no value', () => {
    const get = (name: string) => (name === 'R2_BUCKET' ? '' : full[name]);
    let message = '';
    try {
      readR2Env(get);
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toBe('missing R2_BUCKET');
    for (const value of Object.values(full)) expect(message).not.toContain(value);
  });

  test('names the first one missing, in a fixed order', () => {
    expect(() => readR2Env(() => undefined)).toThrow('missing R2_ACCESS_KEY_ID');
    expect(() => readR2Env((name) => (name === 'R2_ACCESS_KEY_ID' ? 'x' : undefined))).toThrow(
      'missing R2_SECRET_ACCESS_KEY',
    );
  });
});

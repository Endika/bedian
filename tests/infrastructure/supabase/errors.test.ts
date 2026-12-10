import { describe, expect, test } from 'vitest';
import {
  isExistingAccountError,
  mapAccountError,
  mapAuthError,
} from '../../../src/infrastructure/supabase/errors';

const retryable = { name: 'AuthRetryableFetchError', status: 0, message: 'fetch failed' };
const postgrestFetch = { message: 'TypeError: Failed to fetch', code: '' };

describe('mapAuthError', () => {
  test('maps invalid credentials', () => {
    expect(mapAuthError({ status: 400, code: 'invalid_credentials' })).toBe('invalid_credentials');
  });

  test('maps an unconfirmed email', () => {
    expect(mapAuthError({ status: 400, code: 'email_not_confirmed' })).toBe('email_not_confirmed');
  });

  test('maps a fetch TypeError to network', () => {
    expect(mapAuthError(new TypeError('Failed to fetch'))).toBe('network');
  });

  test('maps the retryable fetch error of supabase to network', () => {
    expect(mapAuthError(retryable)).toBe('network');
  });

  test('maps a wrapped fetch failure message to network', () => {
    expect(mapAuthError(postgrestFetch)).toBe('network');
  });

  test('maps anything else to unknown', () => {
    expect(mapAuthError({ code: 'weak_password' })).toBe('unknown');
    expect(mapAuthError({ message: 'boom' })).toBe('unknown');
    expect(mapAuthError({ name: 'Other', message: 12 })).toBe('unknown');
    expect(mapAuthError(new Error('boom'))).toBe('unknown');
  });

  test('copes with values that are not objects', () => {
    expect(mapAuthError(null)).toBe('unknown');
    expect(mapAuthError(undefined)).toBe('unknown');
    expect(mapAuthError('text')).toBe('unknown');
    expect(mapAuthError(42)).toBe('unknown');
  });
});

describe('mapAccountError', () => {
  test('maps network failures', () => {
    expect(mapAccountError(new TypeError('x'))).toBe('network');
    expect(mapAccountError(retryable)).toBe('network');
    expect(mapAccountError(postgrestFetch)).toBe('network');
  });

  test('maps everything else, row level security included, to unknown', () => {
    expect(mapAccountError({ code: '42501', message: 'permission denied' })).toBe('unknown');
    expect(mapAccountError(null)).toBe('unknown');
  });
});

describe('isExistingAccountError', () => {
  test('recognises the codes of an already registered email', () => {
    expect(isExistingAccountError({ code: 'user_already_exists' })).toBe(true);
    expect(isExistingAccountError({ code: 'email_exists' })).toBe(true);
  });

  test('rejects other errors', () => {
    expect(isExistingAccountError({ code: 'weak_password' })).toBe(false);
    expect(isExistingAccountError(null)).toBe(false);
  });
});

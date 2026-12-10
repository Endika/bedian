import { describe, expect, test } from 'vitest';
import {
  EMAIL_EMPTY_MESSAGE,
  EMAIL_INVALID_MESSAGE,
  hasErrors,
  MIN_PASSWORD_LENGTH,
  PASSWORD_MISMATCH_MESSAGE,
  PASSWORD_SHORT_MESSAGE,
  validateCredentials,
  validateEmail,
  validateNewPassword,
} from '../../../src/application/auth/validation';

describe('validateCredentials', () => {
  test('accepts a valid email and a password of 8 characters', () => {
    expect(validateCredentials('ana@example.com', '12345678')).toStrictEqual({});
  });

  test('asks for an email when it is empty or blank', () => {
    expect(validateCredentials('', '12345678')).toStrictEqual({ email: EMAIL_EMPTY_MESSAGE });
    expect(validateCredentials('   ', '12345678')).toStrictEqual({ email: EMAIL_EMPTY_MESSAGE });
  });

  test('asks for a valid email when there is no at sign', () => {
    expect(validateCredentials('ana.example.com', '12345678')).toStrictEqual({
      email: EMAIL_INVALID_MESSAGE,
    });
  });

  test('ignores surrounding spaces around a valid email', () => {
    expect(validateCredentials('  ana@example.com  ', '12345678')).toStrictEqual({});
  });

  test('rejects a password of 7 characters and accepts 8', () => {
    expect(MIN_PASSWORD_LENGTH).toBe(8);
    expect(validateCredentials('a@b', '1234567')).toStrictEqual({
      password: PASSWORD_SHORT_MESSAGE,
    });
    expect(validateCredentials('a@b', '12345678')).toStrictEqual({});
  });

  test('does not trim the password', () => {
    expect(validateCredentials('a@b', '       a')).toStrictEqual({});
  });

  test('reports both fields at once', () => {
    expect(validateCredentials('', '')).toStrictEqual({
      email: EMAIL_EMPTY_MESSAGE,
      password: PASSWORD_SHORT_MESSAGE,
    });
  });

  test('uses the exact Spanish messages', () => {
    expect(EMAIL_EMPTY_MESSAGE).toBe('El mapa está en blanco: escribe tu email.');
    expect(EMAIL_INVALID_MESSAGE).toBe('Ese pergamino no lleva sello: escribe un email válido.');
    expect(PASSWORD_SHORT_MESSAGE).toBe(
      'La cerradura pide más llaves: la contraseña necesita al menos 8 caracteres.',
    );
  });
});

test('hasErrors tells an empty object from one with errors', () => {
  expect(hasErrors({})).toBe(false);
  expect(hasErrors({ email: 'x' })).toBe(true);
});

describe('validateEmail', () => {
  test('flags an empty and a sealless email, accepts a plain one', () => {
    expect(validateEmail('  ')).toBe(EMAIL_EMPTY_MESSAGE);
    expect(validateEmail('ana')).toBe(EMAIL_INVALID_MESSAGE);
    expect(validateEmail(' ana@example.com ')).toBeUndefined();
  });
});

describe('validateNewPassword', () => {
  test('accepts a matching password of the minimum length', () => {
    expect(validateNewPassword('12345678', '12345678')).toStrictEqual({});
  });

  test('flags a short password before anything else', () => {
    expect(validateNewPassword('1234567', '1234567')).toStrictEqual({
      password: PASSWORD_SHORT_MESSAGE,
    });
    expect(validateNewPassword('1234567', 'other')).toStrictEqual({
      password: PASSWORD_SHORT_MESSAGE,
    });
  });

  test('flags a confirmation that differs', () => {
    expect(validateNewPassword('12345678', '12345679')).toStrictEqual({
      confirmation: PASSWORD_MISMATCH_MESSAGE,
    });
    expect(PASSWORD_MISMATCH_MESSAGE).toBe('Las llaves no coinciden: repite la misma contraseña.');
  });
});

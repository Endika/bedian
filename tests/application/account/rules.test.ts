import { describe, expect, test } from 'vitest';
import {
  DELETE_CONFIRMATION,
  EXPORT_FILE_NAME,
  isDeleteConfirmed,
  MAX_DISPLAY_NAME_LENGTH,
  NAME_EMPTY_MESSAGE,
  NAME_TOO_LONG_MESSAGE,
  validateDisplayName,
} from '../../../src/application/account/rules';

describe('validateDisplayName', () => {
  test('accepts 1 and 40 characters', () => {
    expect(validateDisplayName('a')).toBeUndefined();
    expect(validateDisplayName('a'.repeat(40))).toBeUndefined();
  });

  test('rejects empty and blank names', () => {
    expect(validateDisplayName('')).toBe(NAME_EMPTY_MESSAGE);
    expect(validateDisplayName('   ')).toBe(NAME_EMPTY_MESSAGE);
  });

  test('rejects 41 characters', () => {
    expect(validateDisplayName('a'.repeat(41))).toBe(NAME_TOO_LONG_MESSAGE);
  });

  test('measures the name without surrounding spaces', () => {
    expect(validateDisplayName(` ${'a'.repeat(40)} `)).toBeUndefined();
  });

  test('uses the exact Spanish messages and limits', () => {
    expect(MAX_DISPLAY_NAME_LENGTH).toBe(40);
    expect(NAME_EMPTY_MESSAGE).toBe(
      'Una persona sin nombre no cabe en la crónica: escribe un nombre visible.',
    );
    expect(NAME_TOO_LONG_MESSAGE).toBe(
      'El heraldo no sabe pronunciarlo: usa 40 caracteres como máximo.',
    );
  });
});

test('only the exact word confirms the deletion', () => {
  expect(DELETE_CONFIRMATION).toBe('BORRAR');
  expect(isDeleteConfirmed('BORRAR')).toBe(true);
  expect(isDeleteConfirmed('borrar')).toBe(false);
  expect(isDeleteConfirmed(' BORRAR')).toBe(false);
  expect(isDeleteConfirmed('')).toBe(false);
});

test('the export file name is stable', () => {
  expect(EXPORT_FILE_NAME).toBe('bedian-mis-datos.json');
});

import { describe, expect, test } from 'vitest';
import { mapFunctionError } from '../../../src/infrastructure/supabase/functionErrors';

const CODES = ['not_member', 'conflict'] as const;
const httpError = (body: unknown) => ({
  name: 'FunctionsHttpError',
  context: { json: async () => body },
});

describe('mapFunctionError', () => {
  test('reads a code the function answers with, if it is one of the known', async () => {
    expect(await mapFunctionError(httpError({ error: 'conflict' }), CODES)).toBe('conflict');
    expect(await mapFunctionError(httpError({ error: 'not_member' }), CODES)).toBe('not_member');
    expect(await mapFunctionError(httpError({ error: 'other' }), CODES)).toBe('unknown');
  });

  test('with no known codes, any code the function answers with is unknown', async () => {
    expect(await mapFunctionError(httpError({ error: 'conflict' }))).toBe('unknown');
  });

  test('is unknown when the body has no code or cannot be read', async () => {
    const broken = {
      name: 'FunctionsHttpError',
      context: {
        json: async () => {
          throw new SyntaxError('x');
        },
      },
    };
    for (const error of [
      httpError(null),
      httpError({}),
      httpError('boom'),
      broken,
      { name: 'FunctionsHttpError' },
      { name: 'FunctionsHttpError', context: {} },
      { name: 'FunctionsRelayError', context: { json: async () => ({ error: 'conflict' }) } },
      'boom',
      null,
      undefined,
      new Error('x'),
    ]) {
      expect(await mapFunctionError(error, CODES)).toBe('unknown');
    }
  });

  test('is a network error when the request never reached the function', async () => {
    expect(await mapFunctionError(new TypeError('Failed to fetch'), CODES)).toBe('network');
    expect(await mapFunctionError({ name: 'FunctionsFetchError' }, CODES)).toBe('network');
  });
});

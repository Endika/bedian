import { describe, expect, test } from 'vitest';
import {
  mapFunctionError,
  mapFunctionFailure,
} from '../../../src/infrastructure/supabase/functionErrors';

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

describe('mapFunctionFailure', () => {
  test('adds the spend cap the function says it hit', async () => {
    for (const scope of ['daily', 'monthly']) {
      expect(
        await mapFunctionFailure(httpError({ error: 'conflict', scope }), CODES),
      ).toStrictEqual({
        error: 'conflict',
        scope,
      });
    }
  });

  test('leaves out a cap that is missing or is not one', async () => {
    for (const scope of [undefined, 'yearly', 1, null]) {
      expect(
        await mapFunctionFailure(httpError({ error: 'conflict', scope }), CODES),
      ).toStrictEqual({
        error: 'conflict',
      });
    }
  });

  test('says no cap for a code that is not known, or a request that never arrived', async () => {
    expect(
      await mapFunctionFailure(httpError({ error: 'other', scope: 'daily' }), CODES),
    ).toStrictEqual({ error: 'unknown' });
    expect(await mapFunctionFailure(new TypeError('x'), CODES)).toStrictEqual({ error: 'network' });
    expect(await mapFunctionFailure(new Error('x'), CODES)).toStrictEqual({ error: 'unknown' });
  });
});

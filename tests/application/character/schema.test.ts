import { describe, expect, test } from 'vitest';
import {
  boolean,
  dictionary,
  integer,
  list,
  literal,
  Mismatch,
  nullable,
  partial,
  readOrNull,
  shape,
  string,
  tagged,
  withOptional,
} from '../../../src/application/character/schema';

const rejects = (parse: (value: unknown) => unknown, ...values: unknown[]) => {
  for (const value of values) expect(() => parse(value)).toThrow(Mismatch);
};

test('a mismatch is named and says nothing about the data', () => {
  const error = new Mismatch();
  expect(error.name).toBe('Mismatch');
  expect(error.message).toBe('mismatch');
});

test('string accepts only strings', () => {
  expect(string('')).toBe('');
  rejects(string, 1, null, undefined, [], {});
});

test('integer accepts only whole numbers', () => {
  expect(integer(0)).toBe(0);
  expect(integer(-3)).toBe(-3);
  rejects(integer, 1.5, '1', Number.NaN, Number.POSITIVE_INFINITY, null);
});

test('boolean accepts only booleans', () => {
  expect(boolean(false)).toBe(false);
  expect(boolean(true)).toBe(true);
  rejects(boolean, 0, 'true', null);
});

test('literal accepts only the listed strings', () => {
  const parse = literal('a', 'b');
  expect(parse('a')).toBe('a');
  expect(parse('b')).toBe('b');
  rejects(parse, 'c', '', 1, null);
});

test('nullable lets null through and parses the rest', () => {
  const parse = nullable(string);
  expect(parse(null)).toBeNull();
  expect(parse('x')).toBe('x');
  rejects(parse, undefined, 1);
});

test('list parses every item and rejects what is not an array', () => {
  const parse = list(integer);
  expect(parse([])).toStrictEqual([]);
  expect(parse([1, 2])).toStrictEqual([1, 2]);
  rejects(parse, [1, 'x'], {}, 'ab', null, { length: 0 });
});

describe('dictionary', () => {
  const parse = dictionary(integer);

  test('parses every value', () => {
    expect(parse({})).toStrictEqual({});
    expect(parse({ a: 1, b: 2 })).toStrictEqual({ a: 1, b: 2 });
  });

  test('rejects arrays, null and bad values', () => {
    rejects(parse, [], null, 'x', { a: 'x' });
  });

  test('keeps a key called __proto__ as data', () => {
    const parsed = parse(JSON.parse('{"__proto__":1}'));
    expect(Object.keys(parsed)).toStrictEqual(['__proto__']);
    expect(Object.getPrototypeOf(parsed)).toBe(Object.prototype);
  });
});

describe('partial', () => {
  const parse = partial(['a', 'b'], integer);

  test('accepts any subset of the keys', () => {
    expect(parse({})).toStrictEqual({});
    expect(parse({ b: 2 })).toStrictEqual({ b: 2 });
    expect(parse({ a: 1, b: 2 })).toStrictEqual({ a: 1, b: 2 });
  });

  test('rejects other keys, bad values and non-objects', () => {
    rejects(parse, { c: 1 }, { a: 1, c: 1 }, { a: 'x' }, [], null);
  });
});

describe('shape', () => {
  const parse = shape({ name: string, age: integer });

  test('parses exactly the keys of the spec', () => {
    expect(parse({ name: 'a', age: 1 })).toStrictEqual({ name: 'a', age: 1 });
  });

  test('rejects a missing key, an extra key, a bad value and non-objects', () => {
    rejects(
      parse,
      { name: 'a' },
      { name: 'a', age: 1, extra: 1 },
      { name: 'a', age: 'x' },
      [],
      null,
      'x',
    );
  });

  test('rejects a missing key even when another key makes up the count', () => {
    rejects(parse, { name: 'a', other: 1 });
  });

  test('an inherited key does not count as present', () => {
    rejects(shape({ toString: string }), { other: 'x' });
  });

  test('an empty shape accepts only an empty object', () => {
    expect(shape({})({})).toStrictEqual({});
    rejects(shape({}), { a: 1 });
  });
});

describe('tagged', () => {
  const parse = tagged<{ kind: 'a'; n: number } | { kind: 'b' }>('kind', {
    a: shape({ kind: literal('a'), n: integer }),
    b: shape({ kind: literal('b') }),
  });

  test('picks the case by the tag', () => {
    expect(parse({ kind: 'a', n: 1 })).toStrictEqual({ kind: 'a', n: 1 });
    expect(parse({ kind: 'b' })).toStrictEqual({ kind: 'b' });
  });

  test('rejects a tag that is not a string, even when its text names a case', () => {
    rejects(tagged<unknown>('kind', { '1': (value) => value }), { kind: 1 });
  });

  test('rejects an unknown, missing or inherited tag, a bad body and non-objects', () => {
    rejects(parse, { kind: 'c' }, {}, { kind: 1 }, { kind: 'toString' }, { kind: 'a' }, null, []);
  });
});

describe('withOptional', () => {
  const parse = withOptional(shape({ id: string }), { note: string, count: integer });

  test('reads what has none of the optional fields as the base reads it', () => {
    expect(parse({ id: 'a' })).toStrictEqual({ id: 'a' });
    expect(Object.keys(parse({ id: 'a' }))).toStrictEqual(['id']);
  });

  test('reads the optional fields that are there, each by its own parser', () => {
    expect(parse({ id: 'a', note: 'x' })).toStrictEqual({ id: 'a', note: 'x' });
    expect(parse({ id: 'a', note: 'x', count: 2 })).toStrictEqual({ id: 'a', note: 'x', count: 2 });
  });

  test('refuses an optional field that does not read, even null, and any other key', () => {
    expect(() => parse({ id: 'a', note: 3 })).toThrow(Mismatch);
    expect(() => parse({ id: 'a', note: null })).toThrow(Mismatch);
    expect(() => parse({ id: 'a', note: undefined })).toThrow(Mismatch);
    expect(() => parse({ id: 'a', count: 1.5 })).toThrow(Mismatch);
    expect(() => parse({ id: 'a', other: 1 })).toThrow(Mismatch);
  });

  test('refuses what is no record, and what the base refuses', () => {
    expect(() => parse(null)).toThrow(Mismatch);
    expect(() => parse([])).toThrow(Mismatch);
    expect(() => parse({ note: 'x' })).toThrow(Mismatch);
  });
});

describe('readOrNull', () => {
  test('is the value when the parser reads it and null on a mismatch', () => {
    expect(readOrNull(integer, 3)).toBe(3);
    expect(readOrNull(integer, 'x')).toBeNull();
  });

  test('does not hide any other failure', () => {
    const broken = () => {
      throw new RangeError('bug');
    };
    expect(() => readOrNull(broken, 1)).toThrow(RangeError);
  });
});

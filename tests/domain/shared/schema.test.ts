import { describe, expect, test } from 'vitest';
import {
  between,
  boolean,
  cleaned,
  dictionary,
  distinct,
  fields,
  filled,
  integer,
  list,
  literal,
  Mismatch,
  mapped,
  nullable,
  optional,
  orNone,
  partial,
  reader,
  readOrNull,
  shape,
  string,
  tagged,
  that,
  where,
  whole,
  withOptional,
} from '../../../src/domain/shared/schema';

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

const read = <T>(parse: (value: unknown) => T, value: unknown) => reader(parse)(value);

describe('the readers of something from outside', () => {
  test('fields reads what it knows and leaves out the rest, and only an object has fields', () => {
    const parse = fields({ id: integer, name: optional(string) });
    expect(read(parse, { id: 1, name: 'x', owner: 'y' })).toStrictEqual({
      id: 1,
      name: 'x',
    });
    expect(read(parse, { id: 1 })).toStrictEqual({ id: 1, name: undefined });
    for (const body of [null, 'x', [], undefined, {}, { id: 'x' }, { id: 1, name: 1 }]) {
      expect(read(parse, body)).toBeNull();
    }
  });

  test('a reader gives null only for a body that is wrong: a bug is still thrown', () => {
    const broken = () => {
      throw new TypeError('bug');
    };
    expect(() => read(broken, {})).toThrow('bug');
  });

  test('optional gives what was said for a field that is left out, and reads any other value', () => {
    expect(read(optional(string, 'none'), undefined)).toBe('none');
    expect(read(optional(string, 'none'), 'x')).toBe('x');
    expect(read(optional(string, 'none'), null)).toBeNull();
  });

  test('whole takes a whole number from the least to the most', () => {
    expect([2, 3, 5].map((value) => read(whole(2, 5), value))).toStrictEqual([2, 3, 5]);
    for (const value of [1, 6, 2.5, '3', Number.NaN, null]) {
      expect(read(whole(2, 5), value)).toBeNull();
    }
  });

  test('between takes a list of as many items as it says, each of them good', () => {
    const parse = between(1, 2, whole(0, 9));
    expect(read(parse, [1])).toStrictEqual([1]);
    expect(read(parse, [1, 2])).toStrictEqual([1, 2]);
    for (const value of [[], [1, 2, 3], [1, 'x'], { length: 1 }, 'a']) {
      expect(read(parse, value)).toBeNull();
    }
  });

  test('distinct refuses what is there twice, by itself or by its key', () => {
    const numbers = between(0, 9, whole(0, 9));
    expect(read(distinct(numbers), [1, 2])).toStrictEqual([1, 2]);
    expect(read(distinct(numbers), [1, 1])).toBeNull();
    expect(
      read(
        distinct(numbers, (value) => value % 2),
        [1, 3],
      ),
    ).toBeNull();
  });

  test('that, where, mapped and cleaned read what holds, and change it as told', () => {
    const isX = (value: unknown): value is 'x' => value === 'x';
    expect([read(that(isX), 'x'), read(that(isX), 'y')]).toStrictEqual(['x', null]);
    const long = where(string, (text) => text.length > 1);
    expect([read(long, 'xx'), read(long, 'x')]).toStrictEqual(['xx', null]);
    expect(
      read(
        mapped(string, (text) => text.length),
        'xx',
      ),
    ).toBe(2);
    const trimmed = cleaned((text) => text.trim() || null);
    expect([' x ', ' ', 1].map((value) => read(trimmed, value))).toStrictEqual(['x', null, null]);
  });

  test('orNone takes null and a field that is left out as the same', () => {
    const parse = fields({ name: orNone(string) });
    for (const body of [{}, { name: null }])
      expect(read(parse, body)).toStrictEqual({ name: null });
    expect(read(parse, { name: 'x' })).toStrictEqual({ name: 'x' });
    expect(read(parse, { name: 1 })).toBeNull();
  });
});

test('filled puts what an older writer leaves out, never over what is there', () => {
  const parse = filled({ a: 1, b: 2 }, fields({ a: integer, b: integer }));
  expect(read(parse, { b: 5 })).toStrictEqual({ a: 1, b: 5 });
  expect([read(parse, null), read(parse, { b: null })]).toStrictEqual([null, null]);
});

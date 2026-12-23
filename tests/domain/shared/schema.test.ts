import { describe, expect, test } from 'vitest';
import {
  between,
  dictionary,
  distinct,
  fields,
  filled,
  integer,
  literal,
  Mismatch,
  optional,
  partial,
  reader,
  readOrNull,
  shape,
  string,
  tagged,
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

describe('dictionary', () => {
  const parse = dictionary(integer);

  test('parses every value', () => {
    expect(parse({})).toStrictEqual({});
    expect(parse({ a: 1, b: 2 })).toStrictEqual({ a: 1, b: 2 });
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
});

test('filled puts what an older writer leaves out, never over what is there', () => {
  const parse = filled({ a: 1, b: 2 }, fields({ a: integer, b: integer }));
  expect(read(parse, { b: 5 })).toStrictEqual({ a: 1, b: 5 });
  expect([read(parse, null), read(parse, { b: null })]).toStrictEqual([null, null]);
});

import { describe, expect, test } from 'vitest';
import { string } from '../../src/domain/shared/schema';
import {
  between,
  cleaned,
  distinct,
  fields,
  mapped,
  optional,
  orNone,
  parseCampaignBody,
  reader,
  that,
  uuid,
  viewer,
  where,
  whole,
  written,
  writtenOrBlank,
} from '../../src/server/body';

const ID = 'A0000000-0000-4000-8000-00000000000F';
const read = <T>(parse: (value: unknown) => T, value: unknown) => reader(parse)(value);

describe('the readers of a body', () => {
  test('fields reads what it knows and leaves out the rest, and only an object has fields', () => {
    const parse = fields({ id: uuid, name: optional(string) });
    expect(read(parse, { id: ID, name: 'x', owner: 'y' })).toStrictEqual({
      id: ID.toLowerCase(),
      name: 'x',
    });
    expect(read(parse, { id: ID })).toStrictEqual({ id: ID.toLowerCase(), name: undefined });
    for (const body of [null, 'x', [], undefined, {}, { id: 'x' }, { id: ID, name: 1 }]) {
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

  test('written trims a text, counts its characters and takes none that cannot be seen', () => {
    for (const parse of [written(2), writtenOrBlank(2)]) {
      expect(read(parse, ' 🐸🐸\n')).toBe('🐸🐸');
      for (const value of ['abc', 'a\u0007', 5, undefined]) expect(read(parse, value)).toBeNull();
    }
    expect([read(written(2), ' '), read(writtenOrBlank(2), ' ')]).toStrictEqual([null, '']);
  });

  test('a viewer is the group, the game master or somebody', () => {
    expect(['party', 'gm', ID, 'all'].map((value) => read(viewer, value))).toStrictEqual([
      'party',
      'gm',
      ID.toLowerCase(),
      null,
    ]);
  });

  test('a body may only say the campaign', () => {
    expect(parseCampaignBody({ campaignId: ID, x: 1 })).toStrictEqual({
      campaignId: ID.toLowerCase(),
    });
    expect(parseCampaignBody({})).toBeNull();
  });
});

import { describe, expect, test } from 'vitest';
import { readJson } from '../../../src/application/ai/readJson';

describe('readJson', () => {
  test('reads a text that is JSON as it is', () => {
    expect(readJson('{"a":1}')).toStrictEqual({ a: 1 });
    expect(readJson('[1,2]')).toStrictEqual([1, 2]);
  });

  test('reads the object between the first brace and the last, whatever surrounds it', () => {
    expect(readJson('Aquí va:\n```json\n{"a":{"b":2}}\n```\nSuerte.')).toStrictEqual({
      a: { b: 2 },
    });
  });

  test.each(['', 'nada', '{', '} {', '{"a":'])('is undefined for %j', (text) => {
    expect(readJson(text)).toBeUndefined();
  });
});

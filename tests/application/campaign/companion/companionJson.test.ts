import { describe, expect, test } from 'vitest';
import {
  companionFromJson,
  companionToJson,
} from '../../../../src/application/campaign/companion/companionJson';
import { makeCompanion } from './companionFixtures';

describe('a companion as the function answers it', () => {
  test('has the character as the store keeps it, and the personality', () => {
    const companion = makeCompanion();
    const { id, schemaVersion, ...data } = companion.character;
    expect(companionToJson(companion)).toStrictEqual({
      character: { id, schemaVersion, data },
      personality: companion.personality,
    });
  });

  test('is read back as the same companion, whatever the JSON in between', () => {
    const companion = makeCompanion();
    const sent = JSON.parse(JSON.stringify(companionToJson(companion)));
    expect(companionFromJson(sent)).toStrictEqual(companion);
  });
});

describe('what is not a companion', () => {
  const good = () => JSON.parse(JSON.stringify(companionToJson(makeCompanion())));
  // biome-ignore lint/suspicious/noExplicitAny: the JSON is changed at will to break it
  const change = (path: (value: Record<string, any>) => void) => {
    const value = good();
    path(value);
    return value;
  };

  test.each([
    ['null', null],
    ['a list', []],
    ['text', 'x'],
    ['no character', {}],
    ['a character that is not an object', { character: [], personality: good().personality }],
    [
      'an id that is not text',
      change((v) => {
        v.character.id = 3;
      }),
    ],
    [
      'a schema version that is not a number',
      change((v) => {
        v.character.schemaVersion = '1';
      }),
    ],
    [
      'a schema version nobody knows',
      change((v) => {
        v.character.schemaVersion = 99;
      }),
    ],
    [
      'data with an unknown field',
      change((v) => {
        v.character.data.extra = 1;
      }),
    ],
    [
      'data that is not a character',
      change((v) => {
        v.character.data = {};
      }),
    ],
    [
      'a personality that is not there',
      change((v) => {
        delete v.personality;
      }),
    ],
    [
      'a personality with a blank text',
      change((v) => {
        v.personality.fears = ' ';
      }),
    ],
  ])('is null for %s', (_name, value) => {
    expect(companionFromJson(value)).toBeNull();
  });
});

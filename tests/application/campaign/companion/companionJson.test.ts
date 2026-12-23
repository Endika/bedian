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
    [
      'an id that is not text',
      change((v) => {
        v.character.id = 3;
      }),
    ],
    [
      'a schema version nobody knows',
      change((v) => {
        v.character.schemaVersion = 99;
      }),
    ],
    [
      'a personality that is not there',
      change((v) => {
        delete v.personality;
      }),
    ],
  ])('is null for %s', (_name, value) => {
    expect(companionFromJson(value)).toBeNull();
  });
});

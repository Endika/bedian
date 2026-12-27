import { describe, expect, it } from 'vitest';
import { CHARACTER_SCHEMA_VERSION } from '../../../src/domain/character/Character';
import { CharacterRulesError } from '../../../src/domain/character/CharacterRulesError';

describe('CharacterRulesError', () => {
  it('is an error with its own name', () => {
    const error = new CharacterRulesError('unknown-class', 'artificer');
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('CharacterRulesError');
  });

  it('says what is missing, as data and as a message for the logs', () => {
    const error = new CharacterRulesError('unknown-class', 'artificer');
    expect(error.reason).toBe('unknown-class');
    expect(error.reference).toBe('artificer');
    expect(error.message).toBe('unknown-class: "artificer"');
  });
});

describe('the character schema', () => {
  it('starts at version 1', () => {
    expect(CHARACTER_SCHEMA_VERSION).toBe(1);
  });
});

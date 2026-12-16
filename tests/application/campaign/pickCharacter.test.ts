import { describe, expect, test } from 'vitest';
import {
  backToCampaign,
  campaignToReturnTo,
  newCharacterFor,
  suggestedCharacter,
} from '../../../src/application/campaign/pickCharacter';

const ID = 'a0000000-0000-4000-8000-000000000001';

describe('the way to a new character and back', () => {
  test('names the table in the address and returns to it with the character', () => {
    expect(newCharacterFor(ID)).toBe(`/bedian/personajes/nuevo?campana=${ID}`);
    expect(backToCampaign(ID, 'c1')).toBe(`/bedian/campanas/${ID}?personaje=c1`);
  });

  test('only a whole table id is returned to', () => {
    expect(campaignToReturnTo({ campana: ID })).toBe(ID);
    expect(campaignToReturnTo({ campana: ID.toUpperCase() })).toBe(ID.toUpperCase());
    expect(campaignToReturnTo({})).toBeNull();
    for (const bad of ['', 'x', `${ID}x`, `x${ID}`, `${ID}/../..`, '//evil.test']) {
      expect(campaignToReturnTo({ campana: bad })).toBeNull();
    }
  });

  test('suggests the character the address carries', () => {
    expect(suggestedCharacter({ personaje: ID })).toBe(ID);
    expect(suggestedCharacter({ personaje: 'c1' })).toBeNull();
    expect(suggestedCharacter({})).toBeNull();
  });
});

import { describe, expect, test } from 'vitest';
import { itemsOfReference } from '../../../../src/application/character/wizard/catalogue';
import { profile } from './wizardHarness';

describe('the items a reference names', () => {
  test('an item is found by its id, and only that one', () => {
    expect(itemsOfReference(profile, { itemId: 'dice' }).map(({ id }) => id)).toEqual(['dice']);
  });

  test('a category gives the items that belong to it', () => {
    expect(itemsOfReference(profile, { categoryId: 'gaming-sets' }).map(({ id }) => id)).toEqual([
      'dice',
      'dragonchess',
      'playing-cards',
      'three-dragon-ante',
    ]);
  });

  test('an id that nothing has gives nothing', () => {
    expect(itemsOfReference(profile, { itemId: 'nothing' })).toEqual([]);
    expect(itemsOfReference(profile, { categoryId: 'nothing' })).toEqual([]);
  });
});

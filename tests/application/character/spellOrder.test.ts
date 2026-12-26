import { describe, expect, test } from 'vitest';
import { spellOrder } from '../../../src/application/character/spellOrder';
import type { Spell } from '../../../src/domain/rules/RuleProfile';
import { sharedProfile } from '../../fakes/fakeProfiles';

const profile = await sharedProfile();
const named = (...ids: string[]) =>
  ids.map((id) => profile.spells.find((spell) => spell.id === id) as Spell);

describe('the order in which spells are taken for a character nobody chooses for', () => {
  test('one that harms, one that heals and one of any other kind in turn, each as they are listed', () => {
    expect(
      spellOrder(
        named('bane', 'bless', 'cure-wounds', 'guiding-bolt', 'healing-word', 'inflict-wounds'),
      ),
    ).toStrictEqual([
      'guiding-bolt',
      'cure-wounds',
      'bane',
      'inflict-wounds',
      'healing-word',
      'bless',
    ]);
  });

  test('goes on with what is left when a kind runs out', () => {
    expect(spellOrder(named('guidance', 'light', 'mending', 'sacred-flame'))).toStrictEqual([
      'sacred-flame',
      'guidance',
      'light',
      'mending',
    ]);
  });

  test('those of the highest level first', () => {
    expect(spellOrder(named('bane', 'guiding-bolt', 'aid', 'fireball'))).toStrictEqual([
      'fireball',
      'aid',
      'guiding-bolt',
      'bane',
    ]);
  });

  test('is empty for no spells', () => {
    expect(spellOrder([])).toStrictEqual([]);
  });
});

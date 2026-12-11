import { describe, expect, it } from 'vitest';
import { alwaysPreparedSpellIds } from '../../../../src/domain/mechanics/srd/subclassSpells';
import type { CharacterClass } from '../../../../src/domain/rules/RuleProfile';
import { sharedProfile } from '../../../fakes/fakeProfiles';

const profile = await sharedProfile();

const withExtraSubclass = (classId: string): Pick<CharacterClass, 'subclasses'> => {
  const definition = profile.classes.find(({ id }) => id === classId) as CharacterClass;
  const [own] = definition.subclasses as [CharacterClass['subclasses'][number]];
  return {
    subclasses: [
      ...definition.subclasses,
      { ...own, id: 'other', alwaysPreparedSpells: [{ level: 1, spellIds: ['bane'] }] },
    ],
  };
};

describe('alwaysPreparedSpellIds', () => {
  it('lists the spells of the subclass of the character and no other', () => {
    const cleric = withExtraSubclass('cleric');
    expect(alwaysPreparedSpellIds(cleric, 'life-domain', 3, [])).toStrictEqual([
      'aid',
      'bless',
      'cure-wounds',
      'lesser-restoration',
    ]);
    expect(alwaysPreparedSpellIds(cleric, 'other', 3, [])).toStrictEqual(['bane']);
  });

  it('lists nothing for a character with no subclass', () => {
    expect(alwaysPreparedSpellIds(withExtraSubclass('cleric'), null, 20, [])).toStrictEqual([]);
  });
});

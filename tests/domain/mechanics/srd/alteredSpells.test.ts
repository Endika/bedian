import { describe, expect, test } from 'vitest';
import type { Character } from '../../../../src/domain/character/Character';
import { alteredSpellIds } from '../../../../src/domain/mechanics/srd/alteredSpells';
import { resolveCharacter } from '../../../../src/domain/mechanics/srd/resolveCharacter';
import { sharedProfile } from '../../../fakes/fakeProfiles';
import { classLevels, makeCharacter } from '../../character/characterFixtures';

const profile = await sharedProfile();
const altered = (overrides: Partial<Character>) =>
  alteredSpellIds(resolveCharacter(makeCharacter(overrides), profile));
const of = (classId: string, level: number, subclassId: string | null = null) =>
  altered({ classes: [classLevels(classId, level, { subclassId })] });

describe('the spells a feature changes', () => {
  test('are none for who has no such feature', () => {
    expect(of('wizard', 20)).toStrictEqual([]);
    expect(of('cleric', 20)).toStrictEqual([]);
  });

  test('are all of them for a sorcerer that knows metamagic', () => {
    const direct = profile.spells.filter(({ effect }) => effect !== undefined);
    expect(of('sorcerer', 1)).toStrictEqual([]);
    expect(of('sorcerer', 2)).toStrictEqual(direct.map(({ id }) => id));
  });

  test.each(['agonizing-blast', 'eldritch-spear'])(
    'are the cantrips of a warlock with %s that has not the usual one',
    (option) => {
      const warlock = (cantripIds: string[]) =>
        altered({
          classes: [classLevels('warlock', 7)],
          classFeatureChoices: { 'warlock-eldritch-invocations': { invocations: [option] } },
          spells: {
            byClass: { warlock: { cantripIds, preparedIds: [], spellbookIds: [] } },
            bonusCantripIds: {},
          },
        });
      expect(warlock(['poison-spray'])).toStrictEqual([
        'chill-touch',
        'eldritch-blast',
        'poison-spray',
      ]);
      expect(warlock(['poison-spray', 'eldritch-blast'])).toStrictEqual([]);
    },
  );

  test('are those too for one that says nothing of its cantrips', () => {
    const spells = { byClass: {}, bonusCantripIds: {} };
    const classFeatureChoices = {
      'warlock-eldritch-invocations': { invocations: ['agonizing-blast'] },
    };
    expect(
      altered({ classes: [classLevels('warlock', 7)], spells, classFeatureChoices }),
    ).toContain('poison-spray');
  });
});

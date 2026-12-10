import { describe, expect, it } from 'vitest';
import { resolveCharacter } from '../../../../src/domain/mechanics/srd/resolveCharacter';
import {
  masteryOffer,
  weaponMasteryIssues,
} from '../../../../src/domain/mechanics/srd/weaponMasteries';
import type { CharacterClass, Weapon } from '../../../../src/domain/rules/RuleProfile';
import { classLevels, srdProfile } from '../../character/characterFixtures';
import { fighterCharacter, masteredBy, rogueCharacter } from '../../character/creationFixtures';

const profile = await srdProfile();
const classOf = (id: string) => profile.classes.find((entry) => entry.id === id) as CharacterClass;

const weapon = (
  id: string,
  category: Weapon['category'],
  mastery: Weapon['mastery'],
  ranged = false,
): Weapon => ({ ...(profile.weapons[0] as Weapon), id, category, mastery, ranged });

describe('masteryOffer', () => {
  const house = {
    levelAdvancement: { ...profile.levelAdvancement, meleeMasteryClassIds: ['pike-bearer'] },
    weapons: [
      weapon('club', 'simple', 'slow'),
      weapon('mace', 'simple', null),
      weapon('pike', 'martial', 'push'),
      weapon('whip', 'martial', 'slow'),
      weapon('sling', 'simple', 'slow', true),
    ],
  };
  const definition = {
    id: 'slinger',
    weaponMasteryByLevel: [2, 2, 3],
    weaponProficiencies: { categories: ['simple'], weaponIds: ['whip'] },
  } as unknown as CharacterClass;

  it('counts by the level of the class', () => {
    expect([1, 2, 3].map((level) => masteryOffer(house, definition, level).count)).toStrictEqual([
      2, 2, 3,
    ]);
  });

  it('offers the weapons with a mastery that the class is proficient in, by category or by name', () => {
    expect(masteryOffer(house, definition, 1).weaponIds).toStrictEqual(['club', 'whip', 'sling']);
  });

  it('leaves out the ranged weapons for a class whose masteries are for melee weapons', () => {
    expect(masteryOffer(house, { ...definition, id: 'pike-bearer' }, 1).weaponIds).toStrictEqual([
      'club',
      'whip',
    ]);
  });
});

describe('weaponMasteryIssues', () => {
  const issuesOf = (character = fighterCharacter(), against = profile) =>
    weaponMasteryIssues(resolveCharacter(character, against));
  const counted = (classId: string, expected: number) => ({
    code: 'weapon-mastery-count-mismatch',
    subject: classId,
    severity: 'error',
    expected,
  });

  it('has none for a character with the masteries its classes ask for, or with a class that asks for none', () => {
    expect(issuesOf()).toStrictEqual([]);
    expect(issuesOf(rogueCharacter())).toStrictEqual([]);
    expect(issuesOf(fighterCharacter({ classes: [classLevels('wizard', 1)] }))).toStrictEqual([]);
  });

  it('counts them by the level of each class, as the table says', () => {
    expect(
      issuesOf(fighterCharacter({ weaponMasteryIds: { fighter: ['greatsword'] } })),
    ).toStrictEqual([counted('fighter', 3)]);
    expect(issuesOf(fighterCharacter({ weaponMasteryIds: {} }))).toStrictEqual([
      counted('fighter', 3),
    ]);
    const four = masteredBy([classLevels('fighter', 4)]);
    expect(issuesOf(fighterCharacter({ weaponMasteryIds: four }))).toStrictEqual([
      counted('fighter', 3),
    ]);
    expect(
      issuesOf(fighterCharacter({ classes: [classLevels('fighter', 4)], weaponMasteryIds: four })),
    ).toStrictEqual([]);
  });

  it('are weapons of the class with a mastery, once each', () => {
    expect(
      issuesOf(rogueCharacter({ weaponMasteryIds: { rogue: ['greatsword', 'rapier'] } })),
    ).toStrictEqual([
      { code: 'weapon-mastery-not-offered', subject: 'greatsword', severity: 'error' },
    ]);
    expect(
      issuesOf(rogueCharacter({ weaponMasteryIds: { rogue: ['dagger', 'dagger'] } })),
    ).toStrictEqual([{ code: 'weapon-mastery-duplicate', subject: 'dagger', severity: 'error' }]);
    expect(
      issuesOf(rogueCharacter({ weaponMasteryIds: { rogue: ['dagger', 'rope'] } })),
    ).toStrictEqual([{ code: 'weapon-mastery-not-offered', subject: 'rope', severity: 'error' }]);
  });

  it('are for the classes the character has', () => {
    expect(
      issuesOf(
        fighterCharacter({
          weaponMasteryIds: { ...masteredBy([classLevels('fighter', 1)]), rogue: ['dagger'] },
        }),
      ),
    ).toStrictEqual([
      { code: 'weapon-mastery-class-not-held', subject: 'rogue', severity: 'error' },
    ]);
  });

  it('are of each class apart when the character has two', () => {
    const both = fighterCharacter({
      classes: [classLevels('fighter', 1), classLevels('rogue', 1)],
      weaponMasteryIds: {
        fighter: masteredBy([classLevels('fighter', 1)]).fighter as string[],
        rogue: ['dagger'],
      },
    });
    expect(issuesOf(both)).toStrictEqual([counted('rogue', 2)]);
    expect(classOf('rogue').weaponMasteryByLevel[0]).toBe(2);
  });
});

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
const chose = (classId: string, featureId: string, choiceId: string, optionId: string) =>
  altered({
    classes: [classLevels(classId, 7)],
    classFeatureChoices: { [featureId]: { [choiceId]: [optionId] } },
  });

describe('the spells a feature changes', () => {
  test('are none for who has no such feature', () => {
    expect(of('wizard', 20)).toStrictEqual([]);
    expect(of('cleric', 20)).toStrictEqual([]);
  });

  test('are those that heal, for a cleric of life, from the level of the feature', () => {
    expect(of('cleric', 2, 'life-domain')).toStrictEqual([]);
    expect(of('cleric', 3, 'life-domain')).toStrictEqual([
      'cure-wounds',
      'healing-word',
      'mass-healing-word',
      'mass-cure-wounds',
    ]);
  });

  const WIZARD_CANTRIPS = [
    'acid-splash',
    'chill-touch',
    'fire-bolt',
    'poison-spray',
    'ray-of-frost',
    'shocking-grasp',
  ];

  test('are the cantrips of a wizard who evokes, and later its evocations', () => {
    expect(of('wizard', 3, 'evoker')).toStrictEqual(WIZARD_CANTRIPS);
    expect(of('wizard', 6, 'evoker')).toStrictEqual([
      'acid-splash',
      'chill-touch',
      'eldritch-blast',
      'fire-bolt',
      'poison-spray',
      'ray-of-frost',
      'sacred-flame',
      'shocking-grasp',
      'starry-wisp',
      'burning-hands',
      'guiding-bolt',
      'magic-missile',
      'thunderwave',
      'scorching-ray',
      'shatter',
      'fireball',
      'lightning-bolt',
      'ice-storm',
      'cone-of-cold',
      'flame-strike',
      'chain-lightning',
      'freezing-sphere',
      'sunburst',
    ]);
  });

  test('are all of them for a sorcerer, whose magic goes beyond the sheet', () => {
    const direct = profile.spells.filter(({ effect }) => effect !== undefined);
    expect(of('sorcerer', 1)).toStrictEqual(direct.map(({ id }) => id));
  });

  test.each([
    ['cleric', 'cleric-blessed-strikes', 'strikes', 'cleric-potent-spellcasting', ['sacred-flame']],
    [
      'druid',
      'druid-elemental-fury',
      'fury',
      'druid-potent-spellcasting',
      ['poison-spray', 'starry-wisp'],
    ],
    [
      'warlock',
      'warlock-eldritch-invocations',
      'invocations',
      'agonizing-blast',
      ['chill-touch', 'eldritch-blast', 'poison-spray'],
    ],
    [
      'warlock',
      'warlock-eldritch-invocations',
      'invocations',
      'eldritch-spear',
      ['chill-touch', 'eldritch-blast', 'poison-spray'],
    ],
  ])(
    'are the cantrips of a %s that chose, in %s (%s), %s',
    (classId, feature, choice, option, ids) => {
      expect(chose(classId, feature, choice, option)).toStrictEqual(ids);
    },
  );
});

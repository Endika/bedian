import { describe, expect, test } from 'vitest';
import type { Character } from '../../../../src/domain/character/Character';
import { deriveStats } from '../../../../src/domain/character/deriveStats';
import { resolveCharacter } from '../../../../src/domain/mechanics/srd/resolveCharacter';
import { spellBoosts } from '../../../../src/domain/mechanics/srd/spellBoosts';
import { sharedProfile } from '../../../fakes/fakeProfiles';
import { abilityScores, classLevels, makeCharacter } from '../../character/characterFixtures';

const profile = await sharedProfile();

/** Intelligence 16, Wisdom 14 and Charisma 18. */
function boosts(overrides: Partial<Character>, rules = profile) {
  const character = makeCharacter({
    baseAbilityScores: abilityScores(10, 10, 10, 16, 14, 18),
    ...overrides,
  });
  return spellBoosts(resolveCharacter(character, rules), deriveStats(character, rules));
}
const of = (classId: string, level: number, subclassId: string | null = null) =>
  boosts({ classes: [classLevels(classId, level, { subclassId })] });
const chose = (classId: string, level: number, feature: string, choice: string, option: string) =>
  boosts({
    classes: [classLevels(classId, level)],
    classFeatureChoices: { [feature]: { [choice]: [option] } },
  });

describe('what the features of a character add to its spells', () => {
  test('is nothing for who has no such feature', () => {
    expect(of('wizard', 20)).toStrictEqual({});
    expect(of('cleric', 20)).toStrictEqual({});
  });

  test('is, for a cleric of life, on what heals and more with each level', () => {
    expect(of('cleric', 2, 'life-domain')).toStrictEqual({});
    const word = { healsMore: true };
    expect(of('cleric', 3, 'life-domain')).toStrictEqual({
      'cure-wounds': word,
      'healing-word': word,
      'mass-healing-word': word,
      'mass-cure-wounds': word,
      heal: word,
    });
    expect(of('cleric', 6, 'life-domain')['cure-wounds']).toStrictEqual({
      healsMore: true,
      healsCaster: true,
    });
    expect(of('cleric', 17, 'life-domain')['cure-wounds']).toStrictEqual({
      healsMore: true,
      healsCaster: true,
      healsWhole: true,
    });
  });

  test('is Wisdom on the cantrips of a cleric that chose it', () => {
    expect(
      chose('cleric', 7, 'cleric-blessed-strikes', 'strikes', 'cleric-potent-spellcasting'),
    ).toStrictEqual({ 'sacred-flame': { each: 2 } });
  });

  test('is Wisdom on those of a druid, that later reach further', () => {
    const druid = (level: number) =>
      chose('druid', level, 'druid-elemental-fury', 'fury', 'druid-potent-spellcasting');
    expect(druid(14)).toStrictEqual({
      'poison-spray': { each: 2 },
      'produce-flame': { each: 2 },
      'starry-wisp': { each: 2 },
    });
    expect(druid(15)).toStrictEqual({
      'poison-spray': { each: 2, rangeFeet: 300 },
      'produce-flame': { each: 2, rangeFeet: 300 },
      'starry-wisp': { each: 2, rangeFeet: 300 },
    });
  });

  test('is no further reach for a cantrip of a druid that hardly has any', () => {
    const reaching = (rangeFeet: number) => {
      const spells = profile.spells.map((spell) =>
        spell.id === 'starry-wisp' && spell.effect
          ? { ...spell, effect: { ...spell.effect, rangeFeet } }
          : spell,
      );
      const druid = {
        classes: [classLevels('druid', 15)],
        classFeatureChoices: {
          'druid-elemental-fury': { fury: ['druid-potent-spellcasting'] },
        },
      };
      return boosts(druid, { ...profile, spells })['starry-wisp'];
    };
    expect(reaching(5)).toStrictEqual({ each: 2 });
    expect(reaching(10)).toStrictEqual({ each: 2, rangeFeet: 300 });
  });

  test('is reach by the levels of warlock, and not by those of another class', () => {
    const both = boosts({
      classes: [classLevels('wizard', 1), classLevels('warlock', 7)],
      classFeatureChoices: {
        'warlock-eldritch-invocations': { invocations: ['eldritch-spear'] },
      },
    });
    expect(both).toStrictEqual({ 'eldritch-blast': { rangeFeet: 210 } });
  });

  test('is Charisma or reach on the blast of a warlock', () => {
    const warlock = (option: string) =>
      chose('warlock', 7, 'warlock-eldritch-invocations', 'invocations', option);
    expect(warlock('agonizing-blast')).toStrictEqual({ 'eldritch-blast': { each: 4 } });
    expect(warlock('eldritch-spear')).toStrictEqual({ 'eldritch-blast': { rangeFeet: 210 } });
  });

  test('is, for an evoker, on its cantrips and then on its evocations', () => {
    const early = of('wizard', 3, 'evoker');
    expect(new Set(Object.values(early).map((one) => JSON.stringify(one)))).toStrictEqual(
      new Set(['{"halfOnMiss":true}']),
    );
    expect(Object.keys(early)).toStrictEqual(
      profile.spells.filter(({ effect, level }) => effect && level === 0).map(({ id }) => id),
    );
    const later = of('wizard', 6, 'evoker');
    expect(later.fireball).toStrictEqual({ sculpts: true });
    expect(later['chill-touch']).toStrictEqual({ halfOnMiss: true });
    expect(later).not.toHaveProperty('blight');
    const last = of('wizard', 10, 'evoker');
    expect(last.fireball).toStrictEqual({ sculpts: true, once: 3 });
    expect(last['fire-bolt']).toStrictEqual({ halfOnMiss: true, sculpts: true, once: 3 });
    expect(last['guiding-bolt']).toStrictEqual({ sculpts: true });
    expect(last['chill-touch']).toStrictEqual({ halfOnMiss: true });
  });
});

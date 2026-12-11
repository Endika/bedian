import { describe, expect, it } from 'vitest';
import { resolveCharacter } from '../../../../src/domain/mechanics/srd/resolveCharacter';
import {
  cantripGrants,
  cantripsKnownBy,
  casters,
} from '../../../../src/domain/mechanics/srd/spellcasting';
import type { RuleProfile } from '../../../../src/domain/rules/RuleProfile';
import { classLevels, makeCharacter, srdProfile } from '../../character/characterFixtures';

const profile = await srdProfile();

const cantripsOf = (classId: string, character = makeCharacter(), against = profile) => {
  const resolved = resolveCharacter(character, against);
  const caster = casters(resolved).find((entry) => entry.classId === classId);
  return cantripsKnownBy(resolved, caster as NonNullable<typeof caster>);
};

describe('the cantrips an option gives', () => {
  const thaumaturge = (level: number) =>
    makeCharacter({
      classes: [classLevels('cleric', level)],
      classFeatureChoices: { 'cleric-divine-order': { order: ['thaumaturge'] } },
    });

  it('are of the list of its own class, or of the list the effect names', () => {
    const resolved = resolveCharacter(
      makeCharacter({
        classes: [classLevels('paladin', 2)],
        classFeatureChoices: { 'paladin-fighting-style': { style: ['blessed-warrior'] } },
      }),
      profile,
    );
    expect(cantripGrants(resolved)).toStrictEqual([
      { sourceId: 'blessed-warrior', classId: 'paladin', listClassId: 'cleric', count: 2 },
    ]);
    expect(cantripGrants(resolveCharacter(thaumaturge(1), profile))).toStrictEqual([
      { sourceId: 'thaumaturge', classId: 'cleric', listClassId: 'cleric', count: 1 },
    ]);
  });

  it('count in the class that gives them from its own list, and in no other', () => {
    const both = makeCharacter({
      classes: [classLevels('cleric', 1), classLevels('paladin', 2)],
      classFeatureChoices: { 'paladin-fighting-style': { style: ['blessed-warrior'] } },
    });
    expect(cantripsOf('cleric', both)).toBe(3);
  });

  it('wait for the class level the effect asks for, inclusive', () => {
    const late: RuleProfile = {
      ...profile,
      effects: profile.effects.map((entry) =>
        entry.id === 'thaumaturge'
          ? { ...entry, effects: entry.effects.map((effect) => ({ ...effect, minClassLevel: 3 })) }
          : entry,
      ),
    } as never;
    expect(cantripsOf('cleric', thaumaturge(2), late)).toBe(3);
    expect(cantripsOf('cleric', thaumaturge(3), late)).toBe(4);
    expect(cantripsOf('cleric', thaumaturge(4), late)).toBe(5);
  });
});

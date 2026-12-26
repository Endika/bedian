import { describe, expect, test } from 'vitest';
import { levelUpTo, totalLevelOf } from '../../../../src/application/character/levelUp/autoLevel';
import { fillDraft } from '../../../../src/application/character/wizard/autofill';
import { buildCharacter } from '../../../../src/application/character/wizard/build';
import { listOf } from '../../../../src/application/character/wizard/spells';
import type { Character } from '../../../../src/domain/character/Character';
import { deriveStats } from '../../../../src/domain/character/deriveStats';
import { play, profile } from '../wizard/wizardHarness';

function levelOne(classId: string): Character {
  const draft = play([
    { type: 'select-class', classId },
    { type: 'select-species', speciesId: 'human' },
    { type: 'select-background', backgroundId: 'acolyte' },
    { type: 'use-suggested-scores' },
    { type: 'set-increase', which: 'plus-two', abilityId: 'wis' },
    { type: 'set-increase', which: 'plus-one', abilityId: 'int' },
    { type: 'set-name', name: 'X' },
    { type: 'set-gender', gender: 'neutral' },
  ]).draft;
  return buildCharacter(fillDraft(draft, profile), profile) as Character;
}

const classes = profile.classes.map(({ id }) => id);

describe('raising a character', () => {
  test('to its own level is not a change', () => {
    const character = levelOne('fighter');
    expect(levelUpTo(character, profile, 1, null)).toStrictEqual({
      ok: true,
      character,
      warnings: [],
    });
  });

  test('adds the levels one at a time, with the XP and the hit points of each', () => {
    const result = levelUpTo(levelOne('fighter'), profile, 3, null);
    expect(result.ok).toBe(true);
    const { character } = result as { character: Character };
    expect(character.classes[0]).toMatchObject({ classId: 'fighter', level: 3 });
    expect(character.classes[0]?.hitPointRolls).toStrictEqual([6, 6]);
    expect(character.xp).toBe(profile.xpByLevel[2]);
    expect(character.hitPoints.current).toBe(deriveStats(character, profile).maxHitPoints);
  });

  test('counts the levels of every class', () => {
    expect(totalLevelOf({ classes: [{ level: 2 }, { level: 3 }] } as unknown as Character)).toBe(5);
  });

  test.each(classes)('makes a %s of every level up to 20 that the rules accept', (classId) => {
    const result = levelUpTo(levelOne(classId), profile, 20, null);
    expect(result.ok).toBe(true);
    const { character } = result as { character: Character };
    expect(totalLevelOf(character)).toBe(20);
    expect(character.xp).toBe(profile.xpByLevel[19]);
  });

  test('takes the subclass it is asked for when the level offers it, or the first one', () => {
    const klass = profile.classes.find(({ id }) => id === 'cleric');
    const ids = klass?.subclasses.map(({ id }) => id) as string[];
    const picked = (subclass: string | null) =>
      (levelUpTo(levelOne('cleric'), profile, 3, subclass) as { character: Character }).character
        .classes[0]?.subclassId;
    expect(picked(null)).toBe(ids[0]);
    expect(picked(ids[ids.length - 1] as string)).toBe(ids[ids.length - 1]);
    expect(picked('inventado')).toBe(ids[0]);
  });

  test('raises the scores with the feat of the level that asks for it, on the abilities it allows', () => {
    const { character } = levelUpTo(levelOne('fighter'), profile, 4, null) as {
      character: Character;
    };
    const raised = character.feats.filter(
      ({ abilityIncreases }) => Object.keys(abilityIncreases).length > 0,
    );
    expect(raised.length).toBeGreaterThan(0);
    const spent = Object.values(raised[0]?.abilityIncreases ?? {}).reduce(
      (sum, value) => sum + value,
      0,
    );
    expect(spent).toBe(2);
  });

  test('puts the points of a feat on the ability the character is best at among those it allows', () => {
    const draft = play([
      { type: 'select-class', classId: 'fighter' },
      { type: 'select-species', speciesId: 'human' },
      { type: 'select-background', backgroundId: 'soldier' },
      { type: 'use-suggested-scores' },
      ...(['dex', 'str', 'con', 'wis', 'int', 'cha'] as const).map(
        (abilityId, slot) => ({ type: 'assign-score', abilityId, slot }) as const,
      ),
      { type: 'set-increase', which: 'plus-two', abilityId: 'str' },
      { type: 'set-increase', which: 'plus-one', abilityId: 'con' },
      { type: 'set-name', name: 'X' },
      { type: 'set-gender', gender: 'neutral' },
    ]).draft;
    const dexterous = buildCharacter(fillDraft(draft, profile), profile) as Character;
    const { character } = levelUpTo(dexterous, profile, 4, null) as { character: Character };
    const raised = character.feats.flatMap(({ abilityIncreases }) => Object.keys(abilityIncreases));
    expect(raised).toStrictEqual(['dex']);
  });

  test('picks the spells of a caster up to the limits of every level', () => {
    const { character } = levelUpTo(levelOne('wizard'), profile, 5, null) as {
      character: Character;
    };
    const spells = character.spells.byClass.wizard;
    expect(spells?.spellbookIds).toHaveLength(6 + 2 * 4);
    expect(spells?.cantripIds).toHaveLength(4);
  });

  test('takes for a caster something that harms, and spells of all the levels it reaches', () => {
    const { character } = levelUpTo(levelOne('cleric'), profile, 5, null) as {
      character: Character;
    };
    const { cantripIds, preparedIds } = character.spells.byClass
      .cleric as Character['spells']['byClass'][string];
    const levels = preparedIds.map((id) => profile.spells.find((one) => one.id === id)?.level);
    expect(cantripIds).toContain('sacred-flame');
    expect(preparedIds).toContain('guiding-bolt');
    expect(new Set(levels)).toStrictEqual(new Set([1, 2, 3]));
  });

  test('prepares only spells that are in the spellbook it already has, whatever it holds', () => {
    const base = levelOne('wizard');
    const own = base.spells.byClass.wizard as Character['spells']['byClass'][string];
    const lastOnes = listOf(profile, 'wizard')
      .filter(({ level }) => level === 1)
      .slice(-6)
      .map(({ id }) => id);
    const odd: Character = {
      ...base,
      spells: {
        ...base.spells,
        byClass: {
          ...base.spells.byClass,
          wizard: { ...own, spellbookIds: lastOnes, preparedIds: [] },
        },
      },
    };
    const { character } = levelUpTo(odd, profile, 2, null) as { character: Character };
    const spells = character.spells.byClass.wizard as Character['spells']['byClass'][string];
    expect(spells.preparedIds.length).toBeGreaterThan(0);
    for (const id of spells.preparedIds) expect(spells.spellbookIds).toContain(id);
  });
});

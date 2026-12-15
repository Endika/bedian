import { describe, expect, test } from 'vitest';
import {
  buildCompanion,
  type CompanionChoices,
  GENDERS,
  readChoices,
} from '../../../../src/application/character/companion/buildCompanion';
import { validateCreation } from '../../../../src/domain/character/creation';
import { deriveStats } from '../../../../src/domain/character/deriveStats';
import { COMPANION_ID, RAW_CLERIC, RAW_ROGUE } from '../../campaign/companion/companionFixtures';
import { profile } from '../wizard/wizardHarness';

const issuesOf = (raw: unknown) => {
  const read = readChoices(raw, profile);
  return read.ok ? [] : read.issues;
};
const choicesOf = (raw: unknown): CompanionChoices => {
  const read = readChoices(raw, profile);
  if (!read.ok) throw new Error(JSON.stringify(read.issues));
  return read.choices;
};
const change = (over: Record<string, unknown>) => ({ ...RAW_CLERIC, ...over });

test('the genders are the three of the sheet', () => {
  expect(GENDERS).toStrictEqual(['feminine', 'masculine', 'neutral']);
});

describe('reading what the model chose', () => {
  test('gives the choices as they are, with no subclass when the answer leaves it empty', () => {
    expect(choicesOf(RAW_CLERIC)).toStrictEqual({
      name: 'Brunilda',
      gender: 'feminine',
      speciesId: 'dwarf',
      classId: 'cleric',
      subclassId: null,
      backgroundId: 'acolyte',
      alignmentId: 'lawful-neutral',
      abilityOrder: ['wis', 'con', 'str', 'cha', 'dex', 'int'],
      plusTwo: 'wis',
      plusOne: 'int',
      skillIds: ['history', 'medicine'],
      personality: RAW_CLERIC.personality,
    });
  });

  test('takes a subclass of the class, and no subclass when it is missing', () => {
    const subclass = profile.classes.find(({ id }) => id === 'cleric')?.subclasses[0]?.id as string;
    expect(choicesOf(change({ subclassId: subclass })).subclassId).toBe(subclass);
    expect(choicesOf({ ...RAW_CLERIC, subclassId: undefined }).subclassId).toBeNull();
  });

  test('refuses a subclass of another class', () => {
    const other = profile.classes.find(({ id }) => id === 'wizard')?.subclasses[0]?.id as string;
    expect(issuesOf(change({ subclassId: other }))).toStrictEqual([
      { path: 'subclassId', reason: 'not_offered', detail: other },
    ]);
  });

  test('cleans the name: the spaces and what cannot be stored go, a new line is a space', () => {
    expect(choicesOf(change({ name: '  Brun\u0000ilda\nGris ' })).name).toBe('Brunilda Gris');
  });

  test('says what is wrong with each answer, so the model can fix them all at once', () => {
    expect(
      issuesOf({
        name: '',
        gender: 'robot',
        speciesId: 'elfo',
        classId: 'mago',
        subclassId: 'x',
        backgroundId: 'rey',
        alignmentId: 'bueno',
        abilityOrder: ['str'],
        increases: { plusTwo: 'str', plusOne: 'str' },
        skillIds: ['volar'],
        personality: {},
      }),
    ).toStrictEqual([
      { path: 'name', reason: 'too_short' },
      { path: 'gender', reason: 'not_offered', detail: 'robot' },
      { path: 'speciesId', reason: 'not_offered', detail: 'elfo' },
      { path: 'classId', reason: 'not_offered', detail: 'mago' },
      { path: 'subclassId', reason: 'not_offered', detail: 'x' },
      { path: 'backgroundId', reason: 'not_offered', detail: 'rey' },
      { path: 'alignmentId', reason: 'not_offered', detail: 'bueno' },
      { path: 'abilityOrder', reason: 'not_each_ability_once' },
      { path: 'increases.plusTwo', reason: 'not_offered', detail: 'str' },
      { path: 'increases.plusOne', reason: 'not_offered', detail: 'str' },
      { path: 'personality.traits', reason: 'not_text' },
      { path: 'personality.ideals', reason: 'not_text' },
      { path: 'personality.bonds', reason: 'not_text' },
      { path: 'personality.flaws', reason: 'not_text' },
      { path: 'personality.fears', reason: 'not_text' },
      { path: 'personality.groupLine', reason: 'not_text' },
    ]);
  });

  test.each([null, [], 'texto', 3])('refuses %j as a whole', (value) => {
    expect(issuesOf(value)).toStrictEqual([{ path: '', reason: 'not_an_object' }]);
  });

  test('refuses a name that is too long, and a name that is not text', () => {
    expect(issuesOf(change({ name: 'a'.repeat(61) }))).toStrictEqual([
      { path: 'name', reason: 'too_long' },
    ]);
    expect(issuesOf(change({ name: '𝒜'.repeat(31) }))).toStrictEqual([
      { path: 'name', reason: 'too_long' },
    ]);
    expect(issuesOf(change({ name: '𝒜'.repeat(30) }))).toStrictEqual([]);
    expect(issuesOf(change({ name: 5 }))).toStrictEqual([{ path: 'name', reason: 'too_short' }]);
    expect(issuesOf(change({ name: 'a'.repeat(60) }))).toStrictEqual([]);
  });

  test('refuses an order of abilities that does not name each of the six once', () => {
    const wrong = [
      ['wis', 'con', 'str', 'cha', 'dex'],
      ['wis', 'con', 'str', 'cha', 'dex', 'int', 'wis'],
      ['wis', 'wis', 'str', 'cha', 'dex', 'int'],
      'wis',
    ];
    for (const abilityOrder of wrong) {
      expect(issuesOf(change({ abilityOrder }))).toStrictEqual([
        { path: 'abilityOrder', reason: 'not_each_ability_once' },
      ]);
    }
  });

  test('refuses increases that repeat an ability, or that are not an object', () => {
    expect(issuesOf(change({ increases: { plusTwo: 'wis', plusOne: 'wis' } }))).toStrictEqual([
      { path: 'increases', reason: 'same_ability_twice' },
    ]);
    expect(issuesOf(change({ increases: 'wis' }))).toStrictEqual([
      { path: 'increases.plusTwo', reason: 'not_offered', detail: 'undefined' },
      { path: 'increases.plusOne', reason: 'not_offered', detail: 'undefined' },
    ]);
  });

  test('refuses an increase that the background does not offer', () => {
    expect(issuesOf(change({ increases: { plusTwo: 'wis', plusOne: 'dex' } }))).toStrictEqual([
      { path: 'increases.plusOne', reason: 'not_offered', detail: 'dex' },
    ]);
  });

  test('refuses skills that repeat, that are too many or that are not a list', () => {
    expect(issuesOf(change({ skillIds: ['history', 'history'] }))).toStrictEqual([
      { path: 'skillIds', reason: 'repeated' },
    ]);
    expect(issuesOf(change({ skillIds: ['history', 'medicine', 'religion'] }))).toStrictEqual([
      { path: 'skillIds', reason: 'too_many' },
    ]);
    expect(issuesOf(change({ skillIds: [3] }))).toStrictEqual([
      { path: 'skillIds', reason: 'not_offered', detail: '3' },
    ]);
    expect(issuesOf(change({ skillIds: 'history' }))).toStrictEqual([]);
  });

  test('takes fewer skills than the class gives: the code fills the rest', () => {
    expect(issuesOf(change({ skillIds: [] }))).toStrictEqual([]);
  });

  test('judges the skills against the class, not against every skill there is', () => {
    expect(issuesOf(change({ skillIds: ['stealth'] }))).toStrictEqual([
      { path: 'skillIds', reason: 'not_offered', detail: 'stealth' },
    ]);
  });

  test('does not judge what depends on a class or a background that is not there', () => {
    expect(
      issuesOf(change({ classId: 'mago', backgroundId: 'rey', skillIds: ['history'] })),
    ).toStrictEqual([
      { path: 'classId', reason: 'not_offered', detail: 'mago' },
      { path: 'backgroundId', reason: 'not_offered', detail: 'rey' },
      { path: 'increases.plusTwo', reason: 'not_offered', detail: 'wis' },
      { path: 'increases.plusOne', reason: 'not_offered', detail: 'int' },
    ]);
  });
});

describe('building a companion', () => {
  const build = (raw: unknown, level: number) => {
    const built = buildCompanion(choicesOf(raw), profile, level, () => COMPANION_ID);
    if (!built.ok) throw new Error(JSON.stringify(built.issues));
    return built.companion;
  };

  test('makes a character of the level asked that the rules of creation and of the sheet accept', () => {
    const { character } = build(RAW_CLERIC, 3);
    expect(character.id).toBe(COMPANION_ID);
    expect(character.name).toBe('Brunilda');
    expect(character.grammaticalGender).toBe('feminine');
    expect(character.speciesId).toBe('dwarf');
    expect(character.backgroundId).toBe('acolyte');
    expect(character.alignmentId).toBe('lawful-neutral');
    expect(character.classes).toMatchObject([{ classId: 'cleric', level: 3 }]);
    expect(character.xp).toBe(profile.xpByLevel[2]);
    const stats = deriveStats(character, profile);
    expect(character.hitPoints).toStrictEqual({ current: stats.maxHitPoints, temporary: 0 });
  });

  test('gives the same scores whatever the order the standard array is written in', () => {
    const shuffled = {
      ...profile,
      abilityScoreGeneration: {
        ...profile.abilityScoreGeneration,
        standardArray: [10, 15, 8, 13, 14, 12],
      },
    } as typeof profile;
    const built = buildCompanion(choicesOf(RAW_CLERIC), shuffled, 1, () => COMPANION_ID);
    if (!built.ok) throw new Error(JSON.stringify(built.issues));
    expect(built.companion.character.baseAbilityScores).toStrictEqual(
      build(RAW_CLERIC, 1).character.baseAbilityScores,
    );
  });

  test('gives the best score of the standard array to the first of the abilities and so on, plus the increases of the background', () => {
    const { character } = build(RAW_CLERIC, 1);
    const scores = Object.fromEntries(
      deriveStats(character, profile).abilities.map(({ id, score }) => [id, score]),
    );
    // 15, 14, 13, 12, 10, 8 in the order wis, con, str, cha, dex, int; +2 wis and +1 int
    expect(scores).toStrictEqual({ wis: 17, con: 14, str: 13, cha: 12, dex: 10, int: 9 });
    expect(character.baseAbilityScores).toStrictEqual({
      wis: 15,
      con: 14,
      str: 13,
      cha: 12,
      dex: 10,
      int: 8,
    });
    expect(character.backgroundAbilityIncreases).toStrictEqual({ wis: 2, int: 1 });
  });

  test('has the skills the model chose', () => {
    expect(build(RAW_CLERIC, 1).character.proficiencies.skillIds).toStrictEqual([
      'history',
      'medicine',
    ]);
  });

  test('fills the skills the model left out with skills of the class that the background does not give', () => {
    const { skillIds } = build(change({ skillIds: [] }), 1).character.proficiencies;
    const klass = profile.classes.find(({ id }) => id === 'cleric');
    const background = profile.backgrounds.find(({ id }) => id === 'acolyte');
    expect(skillIds).toHaveLength(klass?.skillChoices.count as number);
    expect(skillIds.every((id) => klass?.skillChoices.options.includes(id))).toBe(true);
    expect(skillIds.some((id) => background?.skillProficiencies.includes(id as never))).toBe(false);
  });

  test('keeps the personality in the sheet, with the fears among the flaws', () => {
    const { character, personality } = build(RAW_CLERIC, 3);
    expect(personality).toStrictEqual(RAW_CLERIC.personality);
    expect(character.personality).toStrictEqual({
      traits: RAW_CLERIC.personality.traits,
      ideals: RAW_CLERIC.personality.ideals,
      bonds: RAW_CLERIC.personality.bonds,
      flaws: `${RAW_CLERIC.personality.flaws} Miedos: ${RAW_CLERIC.personality.fears}`,
      relationships: RAW_CLERIC.personality.groupLine,
    });
  });

  test('takes the subclass the model chose, or the first one the level offers', () => {
    const first = profile.classes.find(({ id }) => id === 'cleric')?.subclasses[0];
    const twin = {
      ...profile,
      classes: profile.classes.map((klass) =>
        klass.id === 'cleric'
          ? { ...klass, subclasses: [...klass.subclasses, { ...klass.subclasses[0], id: 'twin' }] }
          : klass,
      ),
    } as typeof profile;
    const subclassOf = (subclassId: string | null, level: number) => {
      const built = buildCompanion(
        { ...choicesOf(RAW_CLERIC), subclassId },
        twin,
        level,
        () => COMPANION_ID,
      );
      return built.ok ? built.companion.character.classes[0]?.subclassId : built.issues;
    };
    expect(subclassOf(null, 3)).toBe(first?.id);
    expect(subclassOf('twin', 3)).toBe('twin');
    expect(subclassOf('twin', 2)).toBeNull();
  });

  test('builds a rogue of level 1 with its own build', () => {
    const { character } = build(RAW_ROGUE, 1);
    expect(character.classes).toMatchObject([{ classId: 'rogue', level: 1 }]);
    expect(character.speciesId).toBe('halfling');
    expect(character.proficiencies.expertiseSkillIds).toHaveLength(2);
    expect(
      validateCreation(character, profile).filter(({ severity }) => severity === 'error'),
    ).toStrictEqual([]);
  });

  test.each(profile.classes.map(({ id }) => id))(
    'builds a %s at level 5 with nothing the rules refuse',
    (classId) => {
      const klass = profile.classes.find(({ id }) => id === classId);
      const raw = change({
        classId,
        speciesId: 'human',
        backgroundId: 'acolyte',
        skillIds: klass?.skillChoices.options.slice(-klass.skillChoices.count),
      });
      const { character } = build(raw, 5);
      expect(character.classes[0]?.level).toBe(5);
    },
  );

  test('is the same for the same choices', () => {
    expect(build(RAW_CLERIC, 3)).toStrictEqual(build(RAW_CLERIC, 3));
  });

  test('reports what the rules of the wizard refuse, by the code of the issue and its subject', () => {
    const noPackages = {
      ...profile,
      classes: profile.classes.map((klass) => ({ ...klass, startingEquipment: [] })),
      backgrounds: profile.backgrounds.map((background) => ({ ...background, equipment: [] })),
    } as typeof profile;
    const built = buildCompanion(choicesOf(RAW_CLERIC), noPackages, 1, () => COMPANION_ID);
    expect(built).toStrictEqual({
      ok: false,
      issues: [
        { path: 'class', reason: 'equipment-package-unknown' },
        { path: 'background', reason: 'equipment-package-unknown' },
      ],
    });
  });
});

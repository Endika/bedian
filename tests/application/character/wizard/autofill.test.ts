import { describe, expect, test } from 'vitest';
import { fillDraft } from '../../../../src/application/character/wizard/autofill';
import { buildCharacter } from '../../../../src/application/character/wizard/build';
import { emptyDraft, type WizardDraft } from '../../../../src/application/character/wizard/draft';
import type { WizardAction } from '../../../../src/application/character/wizard/reducer';
import { isError, validateDraft } from '../../../../src/application/character/wizard/validate';
import { CHARACTER_ID, play, profile, SEED } from './wizardHarness';

const START: readonly WizardAction[] = [
  { type: 'use-suggested-scores' },
  { type: 'set-name', name: 'X' },
  { type: 'set-gender', gender: 'neutral' },
];

function startOf(
  classId: string,
  speciesId: string,
  backgroundId: string,
): readonly WizardAction[] {
  const [two, one] = (
    profile.backgrounds.find(({ id }) => id === backgroundId) as {
      abilityOptions: readonly string[];
    }
  ).abilityOptions;
  return [
    { type: 'select-class', classId },
    { type: 'select-species', speciesId },
    { type: 'select-background', backgroundId },
    ...START,
    { type: 'set-increase', which: 'plus-two', abilityId: two as never },
    { type: 'set-increase', which: 'plus-one', abilityId: one as never },
  ];
}

const draftOf = (classId: string, speciesId: string, backgroundId: string): WizardDraft =>
  play(startOf(classId, speciesId, backgroundId)).draft;

const errorsOf = (draft: WizardDraft) =>
  validateDraft(draft, profile)
    .filter(isError)
    .map(({ code, subject }) => `${code}:${subject}`);

describe('a draft with only its root choices', () => {
  const classes = profile.classes.map(({ id }) => id);

  test.each(classes)('is made valid for a %s of every species and background', (classId) => {
    const failures = profile.species.flatMap(({ id: speciesId }) =>
      profile.backgrounds.flatMap(({ id: backgroundId }) => {
        const errors = errorsOf(fillDraft(draftOf(classId, speciesId, backgroundId), profile));
        return errors.length === 0 ? [] : [`${classId}/${speciesId}/${backgroundId}: ${errors}`];
      }),
    );
    expect(failures).toStrictEqual([]);
  });
});

describe('what it fills', () => {
  const rogue = fillDraft(draftOf('rogue', 'human', 'criminal'), profile);
  const wizard = fillDraft(draftOf('wizard', 'elf', 'sage'), profile);

  test('the skills of the class, avoiding those that the background and the species give', () => {
    const klass = profile.classes.find(({ id }) => id === 'rogue');
    expect(rogue.skillIds).toHaveLength(klass?.skillChoices.count as number);
    const background = profile.backgrounds.find(({ id }) => id === 'criminal');
    expect(rogue.skillIds.some((id) => background?.skillProficiencies.includes(id as never))).toBe(
      false,
    );
  });

  test('the expertise, the tools and the languages the class asks for', () => {
    expect(rogue.expertiseSkillIds).toHaveLength(2);
    expect(rogue.toolIds).toHaveLength(0);
    expect(rogue.languageIds.length).toBeGreaterThan(0);
  });

  test('the packages of the equipment', () => {
    expect(rogue.classPackageId).toBe(
      profile.classes.find(({ id }) => id === 'rogue')?.startingEquipment[0]?.id,
    );
    expect(rogue.backgroundPackageId).toBe(
      profile.backgrounds.find(({ id }) => id === 'criminal')?.equipment[0]?.id,
    );
  });

  test('the spells of a caster, with a spellbook that holds the prepared ones', () => {
    expect(wizard.spells.cantripIds).toHaveLength(3);
    expect(wizard.spells.spellbookIds).toHaveLength(6);
    expect(wizard.spells.preparedIds.every((id) => wizard.spells.spellbookIds.includes(id))).toBe(
      true,
    );
    expect(wizard.spells.preparedIds.length).toBeGreaterThan(0);
  });

  test('the species choices, with a feat that is not the one the background gives', () => {
    const human = fillDraft(draftOf('fighter', 'human', 'criminal'), profile);
    const background = profile.backgrounds.find(({ id }) => id === 'criminal');
    const chosen = Object.values(human.speciesChoices);
    expect(chosen.length).toBeGreaterThan(0);
    expect(chosen).not.toContain(background?.originFeat);
  });

  test.each(['int', 'wis', 'cha'] as const)(
    'casts the spells of a feat, and of a species, with the ability it is best at (%s)',
    (best) => {
      const order = [
        best,
        ...(['int', 'wis', 'cha', 'str', 'dex', 'con'] as const).filter((id) => id !== best),
      ];
      const draft = play([
        ...startOf('fighter', 'tiefling', 'acolyte'),
        ...order.map((abilityId, slot) => ({ type: 'assign-score', abilityId, slot }) as const),
      ]).draft;
      const filled = fillDraft(draft, profile);
      expect(filled.backgroundFeat.abilityId).toBe(best);
      expect(filled.speciesAbility).toBe(best);
    },
  );

  test('keeps the tool of the background that was already chosen', () => {
    const chosen = play([
      ...startOf('barbarian', 'human', 'soldier'),
      { type: 'set-background-tool', itemId: 'playing-cards' },
    ]).draft;
    expect(fillDraft(chosen, profile).backgroundToolId).toBe('playing-cards');
    expect(fillDraft(draftOf('barbarian', 'human', 'soldier'), profile).backgroundToolId).toBe(
      'dice',
    );
  });

  test('keeps the item of a category that was already chosen, and fills the others', () => {
    const chosen = play([
      ...startOf('bard', 'human', 'acolyte'),
      { type: 'set-category-item', categoryId: 'holy-symbols', itemId: 'reliquary' },
    ]).draft;
    expect(fillDraft(chosen, profile).categoryItems).toStrictEqual({
      'holy-symbols': 'reliquary',
      'musical-instruments': 'bagpipes',
    });
  });

  test('the spells and the ability of a feat of spells, from the list of the background', () => {
    const acolyte = fillDraft(draftOf('fighter', 'human', 'acolyte'), profile);
    expect(acolyte.backgroundFeat.abilityId).not.toBeNull();
    expect(acolyte.backgroundFeat.cantripIds).toHaveLength(2);
    expect(acolyte.backgroundFeat.spellIds).toHaveLength(1);
  });

  test('the skills and tools of a feat that gives proficiencies', () => {
    const skilled = fillDraft(
      play([
        { type: 'select-class', classId: 'fighter' },
        { type: 'select-species', speciesId: 'human' },
        { type: 'select-background', backgroundId: 'criminal' },
        { type: 'set-species-choice', choiceId: 'versatile', optionId: 'skilled' },
        ...START,
      ]).draft,
      profile,
    );
    expect(skilled.speciesFeat.skillIds.length + skilled.speciesFeat.toolIds.length).toBe(3);
    expect(errorsOf(skilled).filter((code) => code.startsWith('feat-choice'))).toStrictEqual([]);
  });

  test.each([
    ['only tools when the feat gives no skills', { skills: false }, 0],
    ['only skills when the feat gives no tool', { toolCategoryId: null }, 3],
  ])('the picks of a feat of proficiencies are %s', (_name, change, skills) => {
    const changed = {
      ...profile,
      feats: profile.feats.map((feat) =>
        feat.id === 'skilled' && feat.choices !== null
          ? { ...feat, choices: { ...feat.choices, ...change } }
          : feat,
      ),
    } as typeof profile;
    const base = play([
      { type: 'select-class', classId: 'fighter' },
      { type: 'select-species', speciesId: 'human' },
      { type: 'select-background', backgroundId: 'criminal' },
      { type: 'set-species-choice', choiceId: 'versatile', optionId: 'skilled' },
    ]).draft;
    const { speciesFeat } = fillDraft(base, changed);
    expect(speciesFeat.skillIds).toHaveLength(skills);
    expect(speciesFeat.toolIds).toHaveLength(3 - skills);
  });

  test('a feature option of the class', () => {
    const fighter = fillDraft(draftOf('fighter', 'human', 'soldier'), profile);
    expect(fighter.featureChoices['fighter-fighting-style']?.style).toHaveLength(1);
    expect(fighter.masteryIds).toHaveLength(3);
  });
});

describe('what it keeps', () => {
  test('the picks the draft already has', () => {
    const picked = play([
      { type: 'select-class', classId: 'rogue' },
      { type: 'select-species', speciesId: 'human' },
      { type: 'select-background', backgroundId: 'criminal' },
      { type: 'set-package', which: 'class', id: 'b' },
      { type: 'toggle', field: 'skillIds', id: 'stealth' },
      { type: 'set-species-choice', choiceId: 'skillful', optionId: 'arcana' },
    ]).draft;
    const filled = fillDraft(picked, profile);
    expect(filled.classPackageId).toBe('b');
    expect(filled.skillIds).toContain('stealth');
    expect(filled.speciesChoices.skillful).toBe('arcana');
  });

  test('no class, species or background where there is none, and no package or spell', () => {
    const filled = fillDraft(emptyDraft(SEED, CHARACTER_ID), profile);
    expect(buildCharacter(filled, profile)).toBeNull();
    expect([filled.classId, filled.classPackageId, filled.backgroundPackageId]).toStrictEqual([
      null,
      null,
      null,
    ]);
    expect(filled.spells).toStrictEqual({ cantripIds: [], preparedIds: [], spellbookIds: [] });
  });

  test('the character it builds is the one of the draft, filled', () => {
    expect(
      buildCharacter(fillDraft(draftOf('rogue', 'human', 'criminal'), profile), profile),
    ).not.toBeNull();
  });
});

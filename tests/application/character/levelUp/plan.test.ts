import { describe, expect, test } from 'vitest';
import {
  choiceOf,
  grantedSpellIds,
  type LevelUpPlan,
  planOf,
  previewLevelUp,
  spellChoicesOf,
  stepReady,
} from '../../../../src/application/character/levelUp/plan';
import {
  initialLevelUpState,
  type LevelUpState,
} from '../../../../src/application/character/levelUp/state';
import { listOf } from '../../../../src/application/character/wizard/spells';
import type { ClassAdvancementOption } from '../../../../src/domain/character/Advancement';
import type { Character } from '../../../../src/domain/character/Character';
import { levelUpOptions } from '../../../../src/domain/character/levelUp';
import {
  abilityScores,
  classLevels,
  makeCharacter,
} from '../../../domain/character/characterFixtures';
import { clericCharacter } from '../../../domain/character/creationFixtures';
import { fighterAt, wizardAt } from '../../../domain/character/levelUpFixtures';
import { sharedProfile } from '../../../fakes/fakeProfiles';

const profile = await sharedProfile();
const profileSpells = (classId: string, level: number): string[] =>
  listOf(profile, classId)
    .filter((spell) => spell.level === level)
    .map(({ id }) => id);

function setup(character: Character, state: Partial<LevelUpState>) {
  const options = levelUpOptions(character, profile);
  const full = { ...initialLevelUpState(character), ...state };
  return { options, state: full, plan: planOf(options, full, character) };
}

describe('planOf', () => {
  test('before a class is picked there is only the class step', () => {
    const { plan } = setup(fighterAt(1, 300), {});
    expect(plan).toStrictEqual({
      option: null,
      requests: [],
      steps: ['class'],
      masteries: false,
      spells: null,
    });
  });

  test('a fighter going to level two picks hit points and no more', () => {
    const { plan } = setup(fighterAt(1, 300), { classId: 'fighter' });
    expect(plan.steps).toStrictEqual(['class', 'hit-points', 'review']);
    expect(plan.requests).toStrictEqual([]);
    expect(plan.masteries).toBe(false);
    expect(plan.spells).toBeNull();
  });

  test('level three asks for a subclass, level four for a feat', () => {
    expect(setup(fighterAt(2, 900), { classId: 'fighter' }).plan.steps).toStrictEqual([
      'class',
      'hit-points',
      'subclass',
      'review',
    ]);
    const champion = fighterAt(3, 2700, {
      classes: [{ ...classLevels('fighter', 3), subclassId: 'champion' }],
    });
    expect(setup(champion, { classId: 'fighter' }).plan.steps).toStrictEqual([
      'class',
      'hit-points',
      'features',
      'masteries',
      'review',
    ]);
  });

  test('a wizard going to level two picks spells and its scholar skill', () => {
    const { plan } = setup(wizardAt(1, 300), { classId: 'wizard' });
    expect(plan.steps).toStrictEqual(['class', 'hit-points', 'features', 'spells', 'review']);
    expect(plan.spells).toStrictEqual({
      classId: 'wizard',
      cantrips: 3,
      prepared: 5,
      spellbook: 8,
      maxSpellLevel: 1,
    });
  });

  test('a barbarian opens with nothing to pick but its weapons', () => {
    const { plan } = setup(fighterAt(1, 300), { classId: 'barbarian' });
    expect(plan.steps).toStrictEqual(['class', 'hit-points', 'masteries', 'review']);
  });

  test('a new class asks for its training, and nothing for spells that stay the same', () => {
    const { plan } = setup(fighterAt(1, 300), { classId: 'rogue' });
    expect(plan.steps).toStrictEqual(['class', 'hit-points', 'features', 'masteries', 'review']);
    const cleric = setup(wizardAt(1, 300), { classId: 'cleric' }).plan;
    expect(cleric.steps).toContain('spells');
  });
});

describe('what asks for spells', () => {
  const wizard = wizardAt(1, 300);
  const held = (counts: { cantrips: number; prepared: number; spellbook: number }) => {
    const book = profileSpells('wizard', 1).slice(0, counts.spellbook);
    return {
      ...wizard,
      spells: {
        ...wizard.spells,
        byClass: {
          wizard: {
            cantripIds: profileSpells('wizard', 0).slice(0, counts.cantrips),
            preparedIds: book.slice(0, counts.prepared),
            spellbookIds: book,
          },
        },
      },
    };
  };
  const asks = (counts: Parameters<typeof held>[0]) =>
    setup(held(counts), { classId: 'wizard' }).plan.steps.includes('spells');

  test('only when one of the counts is not the one the level gives', () => {
    expect(asks({ cantrips: 3, prepared: 5, spellbook: 8 })).toBe(false);
    expect(asks({ cantrips: 2, prepared: 5, spellbook: 8 })).toBe(true);
    expect(asks({ cantrips: 3, prepared: 4, spellbook: 8 })).toBe(true);
    expect(asks({ cantrips: 3, prepared: 5, spellbook: 7 })).toBe(true);
  });
});

describe('what asks for a step, by the option of the class', () => {
  const stepsOf = (
    character: Character,
    classId: string,
    change: (option: ClassAdvancementOption) => Partial<ClassAdvancementOption>,
  ) => {
    const options = levelUpOptions(character, profile);
    const patched = {
      ...options,
      classes: options.classes.map((option) =>
        option.classId === classId ? { ...option, ...change(option) } : option,
      ),
    };
    const state = { ...initialLevelUpState(character), classId };
    return planOf(patched, state, character).steps;
  };
  const noSpellLimits = (classId: string, spellbook: number | null) => ({
    classId,
    cantrips: 0,
    prepared: 0,
    spellbook,
    maxSpellLevel: 0,
  });

  test('spells of another class do not count', () => {
    const steps = stepsOf(fighterAt(1, 300), 'fighter', (option) => ({
      spells: {
        ...option.spells,
        classes: [
          { ...noSpellLimits('wizard', null), cantrips: 3 },
          noSpellLimits('fighter', null),
        ],
      },
    }));
    expect(steps).not.toContain('spells');
  });

  test('a class that gives no spells asks for none, held or not', () => {
    const limits = (option: ClassAdvancementOption) => ({
      spells: { ...option.spells, classes: [noSpellLimits(option.classId, null)] },
    });
    expect(stepsOf(fighterAt(1, 300), 'fighter', limits)).not.toContain('spells');
  });

  test('a class without a spellbook does not ask for spells over the size of one', () => {
    const wizard = wizardAt(1, 300);
    const own = wizard.spells.byClass.wizard as NonNullable<Character['spells']['byClass'][string]>;
    const steps = stepsOf(wizard, 'wizard', (option) => ({
      spells: {
        ...option.spells,
        classes: [
          {
            classId: 'wizard',
            cantrips: own.cantripIds.length,
            prepared: own.preparedIds.length,
            spellbook: null,
            maxSpellLevel: 1,
          },
        ],
      },
    }));
    expect(steps).not.toContain('spells');
  });

  test('weapon masteries are asked only when the class lets the character master some', () => {
    const none = { weaponMasteries: { count: 0, weaponIds: [] } } as never;
    expect(stepsOf(fighterAt(1, 300), 'fighter', () => none)).not.toContain('masteries');
    expect(stepsOf(wizardAt(1, 300, { weaponMasteryIds: {} }), 'wizard', () => none)).not.toContain(
      'masteries',
    );
  });

  test('the training of a new class is asked when it gives skills or tools, and not otherwise', () => {
    const grant = (skills: number, tools: number) => () => ({
      featureChoices: [],
      multiclass: {
        skills: { count: skills, skillIds: [] },
        tools: { count: tools, toolIds: [] },
      },
    });
    const fighter = fighterAt(1, 300);
    expect(stepsOf(fighter, 'rogue', grant(1, 1))).toContain('features');
    expect(stepsOf(fighter, 'rogue', grant(1, 0))).toContain('features');
    expect(stepsOf(fighter, 'rogue', grant(0, 1))).toContain('features');
    expect(stepsOf(fighter, 'rogue', grant(0, 0))).not.toContain('features');
    expect(
      stepsOf(fighter, 'rogue', () => ({ featureChoices: [], multiclass: null })),
    ).not.toContain('features');
  });
});

describe('choiceOf and previewLevelUp', () => {
  test('a fighter taking the fixed hit points and no more', () => {
    const fighter = fighterAt(1, 300);
    const { plan, state } = setup(fighter, { classId: 'fighter' });
    expect(choiceOf(state, plan)).toStrictEqual({
      classId: 'fighter',
      hitPoints: { kind: 'fixed' },
      subclassId: null,
      picks: {},
      featDetails: {},
      multiclass: { skillIds: [], toolIds: [] },
      weaponMasteries: null,
      spells: fighter.spells,
      originFeats: null,
      featChoices: null,
      fightingStyleSwaps: [],
    });
    expect(
      (previewLevelUp(fighter, state, plan, profile) as { character: Character }).character.classes,
    ).toStrictEqual([{ classId: 'fighter', subclassId: null, level: 2, hitPointRolls: [6] }]);
  });

  test('a roll is kept, and the multiclass training only goes with a new class', () => {
    const fighter = fighterAt(1, 300);
    const rolled = setup(fighter, {
      classId: 'rogue',
      hitPoints: { kind: 'roll', value: 4 },
      multiclass: { skillIds: ['stealth'], toolIds: [] },
    });
    const choice = choiceOf(rolled.state, rolled.plan);
    expect(choice.hitPoints).toStrictEqual({ kind: 'roll', value: 4 });
    expect(choice.multiclass).toStrictEqual({ skillIds: ['stealth'], toolIds: [] });
    const own = setup(fighter, {
      classId: 'fighter',
      multiclass: { skillIds: ['stealth'], toolIds: [] },
    });
    expect(choiceOf(own.state, own.plan).multiclass).toStrictEqual({ skillIds: [], toolIds: [] });
  });

  test('masteries go in only when asked, and the subclass only when the class has one', () => {
    const asked = setup(fighterAt(3, 2700), { classId: 'fighter', weaponMasteries: ['mace'] });
    expect(choiceOf(asked.state, asked.plan).weaponMasteries).toStrictEqual(['mace']);
    const not = setup(wizardAt(1, 300), {
      classId: 'wizard',
      weaponMasteries: ['mace'],
      subclassId: 'evoker',
    });
    expect(choiceOf(not.state, not.plan).weaponMasteries).toBeNull();
    expect(choiceOf(not.state, not.plan).subclassId).toBeNull();
    const sub = setup(fighterAt(2, 900), { classId: 'fighter', subclassId: 'champion' });
    expect(choiceOf(sub.state, sub.plan).subclassId).toBe('champion');
  });

  test('details are kept for the feats picked, and not for an alternative', () => {
    const fighter = fighterAt(3, 2700);
    const details = {
      'ability-score-improvement': { choices: null, abilityIncreases: { str: 2 } },
      other: { choices: null, abilityIncreases: {} },
    };
    const picked = setup(fighter, {
      classId: 'fighter',
      picks: { 'fighter-ability-score-improvement': { feat: ['ability-score-improvement'] } },
      featDetails: details,
    });
    expect(choiceOf(picked.state, picked.plan).featDetails).toStrictEqual({
      'ability-score-improvement': details['ability-score-improvement'],
    });
  });

  test('details are not kept for an alternative to a feat', () => {
    const paladin = makeCharacter({
      xp: 300,
      classes: [classLevels('paladin', 1)],
      baseAbilityScores: abilityScores(15, 10, 14, 8, 10, 14),
    });
    const alternative = setup(paladin, {
      classId: 'paladin',
      picks: { 'paladin-fighting-style': { style: ['blessed-warrior'] } },
      featDetails: { 'blessed-warrior': { choices: null, abilityIncreases: {} } },
    });
    expect(choiceOf(alternative.state, alternative.plan).featDetails).toStrictEqual({});
    const feat = setup(paladin, {
      classId: 'paladin',
      picks: { 'paladin-fighting-style': { style: ['defense'] } },
      featDetails: { defense: { choices: null, abilityIncreases: {} } },
    });
    expect(choiceOf(feat.state, feat.plan).featDetails).toStrictEqual({
      defense: { choices: null, abilityIncreases: {} },
    });
  });
});

describe('which feat details are kept', () => {
  const details = { choices: null, abilityIncreases: {} };

  test('not those of a pick that is no feat', () => {
    const rogue = setup(fighterAt(1, 300), {
      classId: 'rogue',
      picks: { 'rogue-expertise': { expertise: ['stealth', 'acrobatics'] } },
      featDetails: { stealth: details },
    });
    expect(choiceOf(rogue.state, rogue.plan).featDetails).toStrictEqual({});
  });

  test('not those of an alternative, whatever else the level asks for', () => {
    const paladin = makeCharacter({
      xp: 300,
      classes: [classLevels('paladin', 1)],
      baseAbilityScores: abilityScores(15, 10, 14, 8, 10, 14),
    });
    const { plan, state } = setup(paladin, {
      classId: 'paladin',
      picks: { 'paladin-fighting-style': { style: ['blessed-warrior'] } },
      featDetails: { 'blessed-warrior': details },
    });
    const other = setup(fighterAt(1, 300), { classId: 'rogue' }).plan.requests;
    for (const requests of [
      [...plan.requests, ...other],
      [...other, ...plan.requests],
    ]) {
      expect(choiceOf(state, { ...plan, requests }).featDetails).toStrictEqual({});
    }
  });
});

describe('stepReady', () => {
  const ready = (
    character: Character,
    state: Partial<LevelUpState>,
    step: Parameters<typeof stepReady>[0],
  ) => {
    const s = setup(character, state);
    return stepReady(step, s.state, s.plan, profile);
  };

  test('class, hit points, subclass and review', () => {
    expect(ready(fighterAt(1, 300), {}, 'class')).toBe(false);
    expect(ready(fighterAt(1, 300), { classId: 'fighter' }, 'class')).toBe(true);
    expect(ready(fighterAt(1, 300), { classId: 'fighter' }, 'hit-points')).toBe(false);
    expect(
      ready(fighterAt(1, 300), { classId: 'fighter', hitPoints: { kind: 'fixed' } }, 'hit-points'),
    ).toBe(true);
    expect(ready(fighterAt(2, 900), { classId: 'fighter' }, 'subclass')).toBe(false);
    expect(
      ready(fighterAt(2, 900), { classId: 'fighter', subclassId: 'champion' }, 'subclass'),
    ).toBe(true);
    expect(ready(fighterAt(1, 300), { classId: 'fighter' }, 'review')).toBe(true);
  });

  test('masteries need exactly the count', () => {
    expect(
      ready(fighterAt(1, 300), { classId: 'fighter', weaponMasteries: ['a', 'b'] }, 'masteries'),
    ).toBe(false);
    expect(
      ready(
        fighterAt(1, 300),
        { classId: 'fighter', weaponMasteries: ['a', 'b', 'c'] },
        'masteries',
      ),
    ).toBe(true);
  });

  test('a feat needs its score increases spent', () => {
    const fighter = fighterAt(3, 2700);
    const picks = { 'fighter-ability-score-improvement': { feat: ['ability-score-improvement'] } };
    expect(ready(fighter, { classId: 'fighter' }, 'features')).toBe(false);
    expect(ready(fighter, { classId: 'fighter', picks }, 'features')).toBe(false);
    const half = { 'ability-score-improvement': { choices: null, abilityIncreases: { str: 1 } } };
    expect(ready(fighter, { classId: 'fighter', picks, featDetails: half }, 'features')).toBe(
      false,
    );
    const spent = { 'ability-score-improvement': { choices: null, abilityIncreases: { str: 2 } } };
    expect(ready(fighter, { classId: 'fighter', picks, featDetails: spent }, 'features')).toBe(
      true,
    );
  });

  test('a feat that raises no score needs no increases', () => {
    const picks = { 'fighter-ability-score-improvement': { feat: ['defense'] } };
    expect(ready(fighterAt(3, 2700), { classId: 'fighter', picks }, 'features')).toBe(true);
  });

  test('a new class needs its training picked in full', () => {
    const picks = {
      'rogue-expertise': { expertise: ['stealth', 'acrobatics'] },
      'rogue-thieves-cant': { language: ['elvish'] },
    };
    const base = { classId: 'rogue', picks };
    expect(ready(fighterAt(1, 300), base, 'features')).toBe(false);
    expect(
      ready(
        fighterAt(1, 300),
        { ...base, multiclass: { skillIds: ['stealth'], toolIds: [] } },
        'features',
      ),
    ).toBe(true);
    expect(
      ready(
        fighterAt(1, 300),
        { ...base, multiclass: { skillIds: [], toolIds: ['dice'] } },
        'features',
      ),
    ).toBe(false);
  });

  test('every request of the features needs its picks, not just one', () => {
    const picks = { 'rogue-expertise': { expertise: ['stealth', 'acrobatics'] } };
    const multiclass = { skillIds: ['stealth'], toolIds: [] };
    expect(ready(fighterAt(1, 300), { classId: 'rogue', picks, multiclass }, 'features')).toBe(
      false,
    );
  });

  test('a new class needs the tools it asks for as well as the skills', () => {
    const picks = {
      'rogue-expertise': { expertise: ['stealth', 'acrobatics'] },
      'rogue-thieves-cant': { language: ['elvish'] },
    };
    const multiclass = { skillIds: ['stealth'], toolIds: ['dice', 'cards'] };
    expect(ready(fighterAt(1, 300), { classId: 'rogue', picks, multiclass }, 'features')).toBe(
      false,
    );
  });

  test('a class the character holds no spells of is not ready to pick them', () => {
    const wizard = wizardAt(1, 300);
    expect(ready(wizard, { classId: 'cleric' }, 'spells')).toBe(false);
  });

  test('spells need as many as the limits', () => {
    const wizard = wizardAt(1, 300);
    expect(ready(wizard, { classId: 'wizard' }, 'spells')).toBe(false);
    const own = wizard.spells.byClass.wizard as NonNullable<Character['spells']['byClass'][string]>;
    const full = (extra: Partial<typeof own>) => ({
      ...wizard.spells,
      byClass: {
        wizard: {
          cantripIds: ['a', 'b', 'c'],
          preparedIds: ['1', '2', '3', '4', '5'],
          spellbookIds: ['1', '2', '3', '4', '5', '6', '7', '8'],
          ...extra,
        },
      },
    });
    expect(ready(wizard, { classId: 'wizard', spells: full({}) }, 'spells')).toBe(true);
    expect(
      ready(wizard, { classId: 'wizard', spells: full({ cantripIds: ['a'] }) }, 'spells'),
    ).toBe(false);
    expect(
      ready(wizard, { classId: 'wizard', spells: full({ preparedIds: ['1'] }) }, 'spells'),
    ).toBe(false);
    expect(
      ready(wizard, { classId: 'wizard', spells: full({ spellbookIds: ['1'] }) }, 'spells'),
    ).toBe(false);
    expect(own.cantripIds.length).toBe(3);
  });

  test('a class without a spellbook needs no spellbook spells', () => {
    const wizard = wizardAt(1, 300);
    const s = setup(wizard, { classId: 'cleric' });
    const limits = s.plan.spells as NonNullable<LevelUpPlan['spells']>;
    const spells = {
      ...wizard.spells,
      byClass: {
        ...wizard.spells.byClass,
        cleric: {
          cantripIds: Array.from({ length: limits.cantrips }, (_, i) => `c${i}`),
          preparedIds: Array.from({ length: limits.prepared }, (_, i) => `p${i}`),
          spellbookIds: [],
        },
      },
    };
    expect(stepReady('spells', { ...s.state, spells }, s.plan, profile)).toBe(true);
  });
});

describe('spellChoicesOf', () => {
  test('cantrips and the spells of the levels the class reaches', () => {
    const { plan } = setup(wizardAt(1, 300), { classId: 'wizard' });
    const choices = spellChoicesOf(profile, plan.spells as NonNullable<LevelUpPlan['spells']>, []);
    expect(choices.cantrips.every(({ level }) => level === 0)).toBe(true);
    expect(choices.spells.every(({ level }) => level === 1)).toBe(true);
    expect(choices.cantrips.map(({ id }) => id)).toContain('fire-bolt');
    expect(choices.spells.map(({ id }) => id)).toContain('magic-missile');
  });
});

const grantedOf = (character: Character, state: LevelUpState, plan: LevelUpPlan) =>
  grantedSpellIds(
    character,
    plan.option as ClassAdvancementOption,
    state.subclassId,
    state.picks,
    profile,
  );

describe('what a subclass gives for free', () => {
  const lifeAt3 = () => clericCharacter({ classes: [classLevels('cleric', 2)], xp: 900 });
  const lifeSetup = (state: Partial<LevelUpState>) =>
    setup(lifeAt3(), { classId: 'cleric', ...state });
  const domain = ['aid', 'bless', 'cure-wounds', 'lesser-restoration'];

  test('the spells of the domain chosen at level three are not offered to pick', () => {
    const { state, plan } = lifeSetup({ subclassId: 'life-domain' });
    const granted = grantedOf(lifeAt3(), state, plan);
    expect(granted).toStrictEqual(domain);
    const limits = plan.spells as NonNullable<LevelUpPlan['spells']>;
    const open = spellChoicesOf(profile, limits, []);
    const kept = spellChoicesOf(profile, limits, granted);
    expect(open.spells.map(({ id }) => id)).toEqual(expect.arrayContaining(domain));
    for (const id of domain) expect(kept.spells.map((spell) => spell.id)).not.toContain(id);
    expect(kept.spells).toHaveLength(open.spells.length - 4);
    expect(kept.cantrips).toStrictEqual(open.cantrips);
  });

  test('before a subclass is picked there is nothing granted', () => {
    const { state, plan } = lifeSetup({});
    expect(grantedOf(lifeAt3(), state, plan)).toStrictEqual([]);
  });

  test('a subclass the character already has keeps granting at the next level', () => {
    const cleric = clericCharacter({
      classes: [classLevels('cleric', 3, { subclassId: 'life-domain' })],
      xp: 2700,
    });
    const { state, plan } = setup(cleric, { classId: 'cleric', subclassId: null });
    expect(grantedOf(cleric, state, plan)).toStrictEqual(domain);
  });

  test('a class the character has no levels in grants nothing', () => {
    const { state, plan } = setup(wizardAt(1, 300), { classId: 'cleric' });
    expect(grantedOf(wizardAt(1, 300), state, plan)).toStrictEqual([]);
  });

  test('the subclass of the class being levelled is the one that counts, not that of another', () => {
    const cleric = clericCharacter({
      classes: [classLevels('fighter', 1), classLevels('cleric', 3, { subclassId: 'life-domain' })],
      xp: 6500,
    });
    const { state, plan } = setup(cleric, { classId: 'cleric', subclassId: null });
    expect(grantedOf(cleric, state, plan)).toStrictEqual(domain);
  });

  test('the options the character picked decide which spells of a subclass count', () => {
    const druid = makeCharacter({
      classes: [classLevels('druid', 3, { subclassId: 'circle-of-the-land' })],
      xp: 2700,
      classFeatureChoices: { 'land-circle-of-the-land-spells': { terrain: ['arid'] } },
    });
    const { state, plan } = setup(druid, { classId: 'druid' });
    expect(grantedOf(druid, state, plan)).toStrictEqual(['blur', 'fire-bolt', 'burning-hands']);
    const picked = {
      ...state,
      picks: { 'land-circle-of-the-land-spells': { terrain: ['polar'] } },
    };
    expect(grantedOf(druid, picked, plan)).toStrictEqual([
      'blur',
      'fire-bolt',
      'burning-hands',
      'hold-person',
      'fog-cloud',
      'ray-of-frost',
    ]);
  });
});

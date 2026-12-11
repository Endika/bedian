import { describe, expect, test } from 'vitest';
import { buildCharacter } from '../../../../src/application/character/wizard/build';
import {
  expertiseSelection,
  featureChoices,
  skillSelection,
} from '../../../../src/application/character/wizard/classChoices';
import {
  chosenPackages,
  equipmentOf,
  packagesOf,
} from '../../../../src/application/character/wizard/equipment';
import { createWizardReducer } from '../../../../src/application/character/wizard/reducer';
import type {
  ClassFeature,
  FeatureChoice,
  RuleProfile,
} from '../../../../src/domain/rules/RuleProfile';
import { freshState, play, profile } from './wizardHarness';

const ALTERNATIVE = { id: 'druidic-warrior', name: 'Guerrera druídica', description: 'Texto.' };

/** The SRD with its fighter and warlock changed, to reach what the SRD classes never ask at level 1. */
const patched: RuleProfile = {
  ...profile,
  classes: profile.classes.map((klass) => {
    const change = (id: string, edit: (feature: ClassFeature) => ClassFeature) => ({
      ...klass,
      features: klass.features.map((feature) => (feature.id === id ? edit(feature) : feature)),
    });
    if (klass.id === 'fighter') {
      const withAlternative = change('fighter-fighting-style', (feature) => ({
        ...feature,
        choices: feature.choices.map((choice: FeatureChoice) =>
          choice.kind === 'feat' ? { ...choice, alternatives: [ALTERNATIVE] } : choice,
        ),
      }));
      return {
        ...withAlternative,
        features: withAlternative.features.map((feature, index) =>
          index === 0
            ? {
                ...feature,
                levels: [1],
                level: 1,
                choices: [
                  ...feature.choices,
                  {
                    kind: 'skill' as const,
                    id: 'any-skill',
                    count: 1,
                    pool: { source: 'any' as const, skillIds: null },
                  },
                  {
                    kind: 'skill' as const,
                    id: 'class-skill',
                    count: 1,
                    pool: { source: 'class-skills' as const, skillIds: null },
                  },
                  {
                    kind: 'skill' as const,
                    id: 'narrow-expertise',
                    count: 1,
                    pool: { source: 'proficient' as const, skillIds: ['stealth'] },
                  },
                ],
              }
            : feature,
        ),
      };
    }
    if (klass.id === 'warlock') {
      return change('warlock-eldritch-invocations', (feature) => ({
        ...feature,
        choices: feature.choices.map((choice: FeatureChoice) =>
          choice.kind === 'options' ? { ...choice, count: 2, countProgressionId: null } : choice,
        ),
      }));
    }
    return klass;
  }),
};

const run = (actions: Parameters<typeof play>[0]) =>
  actions.reduce(createWizardReducer(patched), freshState());

describe('a class that asks for more than the SRD does at level 1', () => {
  test('a feat alternative is kept as a choice of the class, not as a feat', () => {
    const state = run([
      { type: 'select-class', classId: 'fighter' },
      { type: 'select-species', speciesId: 'human' },
      { type: 'select-background', backgroundId: 'soldier' },
      {
        type: 'pick-feature-option',
        featureId: 'fighter-fighting-style',
        choiceId: 'style',
        optionId: ALTERNATIVE.id,
      },
    ]);
    const character = buildCharacter(state.draft, patched);
    expect(character?.classFeatureChoices).toEqual({
      'fighter-fighting-style': { style: [ALTERNATIVE.id] },
    });
    expect(character?.feats.some(({ featId }) => featId === ALTERNATIVE.id)).toBe(false);
  });

  test('a skill to pick from any list adds to the count and to the offer', () => {
    const fighter = patched.classes.find(({ id }) => id === 'fighter');
    if (fighter === undefined) throw new Error('no fighter');
    const selection = skillSelection(fighter, patched);
    expect(selection.max).toBe(fighter.skillChoices.count + 2);
    expect([...selection.offered].sort()).toEqual(patched.skills.map(({ id }) => id).sort());
    expect(expertiseSelection(fighter, ['stealth', 'arcana'])).toEqual({
      max: 1,
      offered: ['stealth'],
    });
    expect(featureChoices(fighter, freshState().draft, patched).map(({ kind }) => kind)).toEqual([
      'feat',
    ]);
  });

  test('an options choice with several picks takes them up to the count', () => {
    const warlock = patched.classes.find(({ id }) => id === 'warlock') as NonNullable<
      ReturnType<typeof patched.classes.find>
    >;
    const reduce = createWizardReducer(patched);
    let state = reduce(freshState(), { type: 'select-class', classId: 'warlock' });
    for (let turn = 0; turn < 3; turn += 1) {
      const held = state.draft.featureChoices['warlock-eldritch-invocations']?.invocations ?? [];
      const view = featureChoices(warlock, state.draft, patched).find(
        ({ kind }) => kind === 'options',
      );
      const next =
        view?.kind === 'options' ? view.options.find(({ id }) => !held.includes(id)) : undefined;
      state = reduce(state, {
        type: 'pick-feature-option',
        featureId: 'warlock-eldritch-invocations',
        choiceId: 'invocations',
        optionId: (next as NonNullable<typeof next>).id,
      });
    }
    expect(state.draft.featureChoices['warlock-eldritch-invocations']?.invocations).toHaveLength(2);
  });
});

describe('the equipment of a monk', () => {
  test('the tool it chooses is in the pack', () => {
    const state = play([
      { type: 'select-class', classId: 'monk' },
      { type: 'select-species', speciesId: 'human' },
      { type: 'select-background', backgroundId: 'acolyte' },
      { type: 'toggle', field: 'toolIds', id: 'flute' },
      { type: 'set-package', which: 'class', id: 'a' },
    ]);
    const items = equipmentOf(
      state.draft,
      packagesOf(
        chosenPackages(
          state.draft,
          profile.classes.find(({ id }) => id === 'monk') ?? null,
          profile.backgrounds.find(({ id }) => id === 'acolyte') ?? null,
        ),
      ),
      profile,
    ).map(({ itemId }) => itemId);
    expect(items).toContain('flute');
  });
});

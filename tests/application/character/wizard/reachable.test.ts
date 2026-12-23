import { describe, expect, test } from 'vitest';
import { issueMessage } from '../../../../src/application/character/wizard/issueMessages';
import { validateDraft } from '../../../../src/application/character/wizard/validate';
import type { WizardAction } from '../../../../src/application/character/wizard/WizardAction';
import { freshState, play, profile } from './wizardHarness';

/** A small deterministic generator, so the walks are the same on every run. */
function generator(seed: number) {
  let state = seed;
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
  return <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)] as T;
}

const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const;
const ids = (table: readonly { id: string }[]) => table.map(({ id }) => id);
const items = ids([...profile.items, ...profile.weapons, ...profile.armors]);
const feats = ids(profile.feats);
const optionIds = profile.classes.flatMap((klass) =>
  klass.features.flatMap((feature) =>
    feature.choices.flatMap((choice) =>
      choice.kind === 'options'
        ? choice.options.map(({ id }) => ({ feature: feature.id, choice: choice.id, id }))
        : [],
    ),
  ),
);

function randomAction(pick: ReturnType<typeof generator>): WizardAction {
  const kind = pick([
    'select-class',
    'select-class',
    'select-species',
    'select-species',
    'select-background',
    'select-background',
    'species-choice',
    'species-ability',
    'alignment',
    'toggle',
    'toggle',
    'toggle',
    'toggle',
    'method',
    'assign',
    'suggested',
    'point-buy',
    'point-buy',
    'mode',
    'increase',
    'increase',
    'bg-tool',
    'feature',
    'feature',
    'feat-field',
    'feat-pick',
    'feat-pick',
    'package',
    'package',
    'category',
    'buy',
    'return',
    'spell',
    'spell',
    'spell',
  ] as const);
  const feature = pick(optionIds);
  switch (kind) {
    case 'select-class':
      return { type: kind, classId: pick(ids(profile.classes)) };
    case 'select-species':
      return { type: kind, speciesId: pick(ids(profile.species)) };
    case 'select-background':
      return { type: kind, backgroundId: pick(ids(profile.backgrounds)) };
    case 'species-choice': {
      const choice = pick(profile.species.flatMap(({ choices }) => choices));
      const options =
        choice.kind === 'lineage'
          ? ids(choice.options)
          : choice.kind === 'skill'
            ? ids(profile.skills)
            : feats;
      return { type: 'set-species-choice', choiceId: choice.id, optionId: pick(options) };
    }
    case 'species-ability':
      return { type: 'set-species-ability', abilityId: pick(ABILITIES) };
    case 'alignment':
      return { type: 'set-alignment', alignmentId: pick(ids(profile.alignments)) };
    case 'toggle':
      return {
        type: 'toggle',
        field: pick([
          'languageIds',
          'skillIds',
          'expertiseSkillIds',
          'toolIds',
          'masteryIds',
        ] as const),
        id: pick([...ids(profile.skills), ...ids(profile.languages), ...items]),
      };
    case 'method':
      return {
        type: 'set-method',
        method: pick(['standard-array', 'point-buy', 'rolled'] as const),
      };
    case 'assign':
      return {
        type: 'assign-score',
        abilityId: pick(ABILITIES),
        slot: pick([0, 1, 2, 3, 4, 5, null]),
      };
    case 'suggested':
      return { type: 'use-suggested-scores' };
    case 'point-buy':
      return {
        type: 'adjust-point-buy',
        abilityId: pick(ABILITIES),
        direction: pick([1, -1] as const),
      };
    case 'mode':
      return { type: 'set-increase-mode', mode: pick(['two-one', 'one-one-one'] as const) };
    case 'increase':
      return {
        type: 'set-increase',
        which: pick(['plus-two', 'plus-one'] as const),
        abilityId: pick(ABILITIES),
      };
    case 'bg-tool':
      return { type: 'set-background-tool', itemId: pick([null, ...items]) };
    case 'feature':
      return {
        type: 'pick-feature-option',
        featureId: feature.feature,
        choiceId: feature.choice,
        optionId: pick([feature.id, ...feats]),
      };
    case 'feat-field':
      return {
        type: 'set-feat-field',
        source: pick(['background', 'species'] as const),
        field: 'listClassId',
        value: pick(ids(profile.classes)),
      };
    case 'feat-pick':
      return {
        type: 'toggle-feat-pick',
        source: pick(['background', 'species'] as const),
        field: pick(['cantripIds', 'spellIds', 'skillIds', 'toolIds'] as const),
        id: pick([...ids(profile.spells), ...ids(profile.skills), ...items]),
      };
    case 'package':
      return {
        type: 'set-package',
        which: pick(['class', 'background'] as const),
        id: pick(['a', 'b', 'c']),
      };
    case 'category':
      return {
        type: 'set-category-item',
        categoryId: pick(ids(profile.itemCategories)),
        itemId: pick(items),
      };
    case 'buy':
      return { type: 'buy', itemId: pick(items) };
    case 'return':
      return { type: 'return', itemId: pick(items) };
    case 'spell':
      return {
        type: 'toggle-spell',
        list: pick(['cantripIds', 'preparedIds', 'spellbookIds'] as const),
        id: pick(ids(profile.spells)),
      };
  }
}

const brokenText = issueMessage(
  { code: 'invalid-level', subject: 'level', severity: 'error' },
  profile,
  null,
);

describe('what a person can reach through the wizard', () => {
  test('no walk of actions makes a problem that only a broken draft should have', () => {
    const seen = new Map<string, string>();
    for (let walk = 0; walk < 150; walk += 1) {
      const pick = generator(walk + 1);
      let state = freshState();
      for (let turn = 0; turn < 80; turn += 1) {
        state = play([randomAction(pick)], state);
        if (turn % 20 === 19) {
          for (const found of validateDraft(state.draft, profile)) {
            if (issueMessage(found, profile, null) === brokenText)
              seen.set(found.code, found.subject);
          }
        }
      }
    }
    expect([...seen]).toEqual([]);
  }, 30_000);
});

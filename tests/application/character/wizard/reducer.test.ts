import { describe, expect, test } from 'vitest';
import {
  baseScores,
  pointBuyStatus,
  rolledOf,
} from '../../../../src/application/character/wizard/abilities';
import { classOf } from '../../../../src/application/character/wizard/catalogue';
import { emptyDraft, type WizardDraft } from '../../../../src/application/character/wizard/draft';
import {
  chosenPackages,
  packagesOf,
  remainingOf,
} from '../../../../src/application/character/wizard/equipment';
import { backgroundOf } from '../../../../src/application/character/wizard/origin';
import { createWizardReducer } from '../../../../src/application/character/wizard/reducer';
import type { WizardAction } from '../../../../src/application/character/wizard/WizardAction';
import type { Item, RuleProfile } from '../../../../src/domain/rules/RuleProfile';
import {
  CHARACTER_ID,
  fighterActions,
  freshState,
  play,
  profile,
  SEED,
  wizardActions,
} from './wizardHarness';

const draftAfter = (...actions: Parameters<typeof play>[0]) => play(actions).draft;

describe('navigation', () => {
  test('going to a step remembers it was visited, once', () => {
    const state = play([
      { type: 'go', step: 'origin' },
      { type: 'go', step: 'class' },
      { type: 'go', step: 'origin' },
    ]);
    expect(state.step).toBe('origin');
    expect(state.visited).toEqual(['class', 'origin']);
  });

  test('going back changes nothing of the draft', () => {
    const before = play(fighterActions);
    expect(
      play(
        [
          { type: 'go', step: 'identity' },
          { type: 'go', step: 'class' },
        ],
        before,
      ).draft,
    ).toBe(before.draft);
  });
});

describe('class, background and species', () => {
  test('changing the class clears what depends on it, and keeping it keeps everything', () => {
    const full = play(fighterActions);
    expect(play([{ type: 'select-class', classId: 'fighter' }], full).draft).toBe(full.draft);
    const other = play([{ type: 'select-class', classId: 'rogue' }], full).draft;
    expect(other).toMatchObject({
      classId: 'rogue',
      skillIds: [],
      expertiseSkillIds: [],
      toolIds: [],
      featureChoices: {},
      masteryIds: [],
      classPackageId: null,
      categoryItems: {},
      purchases: [],
      spells: { cantripIds: [], preparedIds: [], spellbookIds: [] },
      languageIds: ['elvish', 'dwarvish'],
      backgroundId: 'soldier',
    });
  });

  test('changing the background clears its picks and sets the list of its feat', () => {
    const full = play(fighterActions);
    expect(play([{ type: 'select-background', backgroundId: 'soldier' }], full).draft).toBe(
      full.draft,
    );
    const sage = play([{ type: 'select-background', backgroundId: 'sage' }], full).draft;
    expect(sage).toMatchObject({
      backgroundId: 'sage',
      increasePlusTwo: null,
      increasePlusOne: null,
      backgroundToolId: null,
      backgroundPackageId: null,
      categoryItems: {},
      purchases: [],
    });
    expect(sage.backgroundFeat.listClassId).toBe('wizard');
    expect(
      play([
        { type: 'select-background', backgroundId: 'soldier' },
        { type: 'select-background', backgroundId: 'criminal' },
      ]).draft.backgroundFeat.listClassId,
    ).toBeNull();
  });

  test('changing the species clears its choices; one with spells gets an ability', () => {
    const human = draftAfter(
      { type: 'select-species', speciesId: 'human' },
      { type: 'set-species-choice', choiceId: 'skillful', optionId: 'stealth' },
    );
    expect(human.speciesChoices).toEqual({ skillful: 'stealth' });
    expect(
      draftAfter(
        { type: 'select-species', speciesId: 'human' },
        { type: 'select-species', speciesId: 'human' },
      ).speciesAbility,
    ).toBeNull();
    const tiefling = draftAfter({ type: 'select-species', speciesId: 'tiefling' });
    expect(tiefling).toMatchObject({ speciesChoices: {}, speciesAbility: null });
    const dwarf = play(
      [{ type: 'select-species', speciesId: 'dwarf' }],
      play([{ type: 'select-species', speciesId: 'tiefling' }]),
    );
    expect(dwarf.draft.speciesAbility).toBeNull();
  });

  test('a lineage with spells leaves the ability to be chosen, and keeps the one picked', () => {
    const elf = draftAfter(
      { type: 'select-species', speciesId: 'elf' },
      { type: 'set-species-choice', choiceId: 'elven-lineage', optionId: 'elven-lineage-drow' },
    );
    expect(elf.speciesAbility).toBeNull();
    const wise = play(
      [
        { type: 'set-species-ability', abilityId: 'wis' },
        {
          type: 'set-species-choice',
          choiceId: 'elven-lineage',
          optionId: 'elven-lineage-high-elf',
        },
      ],
      play([
        { type: 'select-species', speciesId: 'elf' },
        { type: 'set-species-choice', choiceId: 'elven-lineage', optionId: 'elven-lineage-drow' },
      ]),
    );
    expect(wise.draft.speciesAbility).toBe('wis');
  });

  test('a choice the species does not have is refused, and a new feat clears the picks of the old one', () => {
    const base = play([{ type: 'select-species', speciesId: 'human' }]);
    expect(
      play([{ type: 'set-species-choice', choiceId: 'nope', optionId: 'x' }], base).draft,
    ).toBe(base.draft);
    expect(
      play([{ type: 'set-species-choice', choiceId: 'x', optionId: 'y' }]).draft.speciesChoices,
    ).toEqual({});
    const skilled = play(
      [
        { type: 'set-species-choice', choiceId: 'versatile', optionId: 'skilled' },
        { type: 'toggle-feat-pick', source: 'species', field: 'skillIds', id: 'arcana' },
      ],
      base,
    );
    expect(skilled.draft.speciesFeat.skillIds).toEqual(['arcana']);
    const again = play(
      [{ type: 'set-species-choice', choiceId: 'versatile', optionId: 'skilled' }],
      skilled,
    );
    expect(again.draft.speciesFeat.skillIds).toEqual(['arcana']);
    const changed = play(
      [{ type: 'set-species-choice', choiceId: 'versatile', optionId: 'alert' }],
      skilled,
    );
    expect(changed.draft.speciesFeat.skillIds).toEqual([]);
    const skill = play(
      [{ type: 'set-species-choice', choiceId: 'skillful', optionId: 'arcana' }],
      skilled,
    );
    expect(skill.draft.speciesFeat.skillIds).toEqual(['arcana']);
  });

  test('the alignment, name, gender and personality are set as given', () => {
    const draft = draftAfter(
      { type: 'set-alignment', alignmentId: 'neutral' },
      { type: 'set-name', name: 'Brisa' },
      { type: 'set-gender', gender: 'masculine' },
      { type: 'set-personality', field: 'bonds', text: 'Un hermano' },
    );
    expect(draft).toMatchObject({
      alignmentId: 'neutral',
      name: 'Brisa',
      gender: 'masculine',
      personality: { bonds: 'Un hermano', traits: '' },
    });
    expect(play([{ type: 'set-alignment', alignmentId: null }]).draft.alignmentId).toBeNull();
  });
});

describe('lists with limits', () => {
  test('nothing is picked before there is a class, except languages', () => {
    expect(draftAfter({ type: 'toggle', field: 'skillIds', id: 'insight' }).skillIds).toEqual([]);
    expect(draftAfter({ type: 'toggle', field: 'languageIds', id: 'elvish' }).languageIds).toEqual([
      'elvish',
    ]);
  });

  test('a pick is added, taken back, and refused when not offered or over the maximum', () => {
    const fighter = play([{ type: 'select-class', classId: 'fighter' }]);
    const one = play([{ type: 'toggle', field: 'skillIds', id: 'insight' }], fighter);
    expect(one.draft.skillIds).toEqual(['insight']);
    expect(
      play([{ type: 'toggle', field: 'skillIds', id: 'insight' }], one).draft.skillIds,
    ).toEqual([]);
    expect(
      play([{ type: 'toggle', field: 'skillIds', id: 'arcana' }], fighter).draft.skillIds,
    ).toEqual([]);
    const two = play([{ type: 'toggle', field: 'skillIds', id: 'survival' }], one);
    expect(
      play([{ type: 'toggle', field: 'skillIds', id: 'history' }], two).draft.skillIds,
    ).toEqual(['insight', 'survival']);
  });

  test('taking back a skill also takes it from the expertise', () => {
    const rogue = play([
      { type: 'select-class', classId: 'rogue' },
      { type: 'toggle', field: 'skillIds', id: 'stealth' },
      { type: 'toggle', field: 'expertiseSkillIds', id: 'stealth' },
    ]);
    expect(rogue.draft.expertiseSkillIds).toEqual(['stealth']);
    expect(
      play([{ type: 'toggle', field: 'skillIds', id: 'stealth' }], rogue).draft.expertiseSkillIds,
    ).toEqual([]);
    expect(
      play([{ type: 'toggle', field: 'expertiseSkillIds', id: 'stealth' }], rogue).draft.skillIds,
    ).toEqual(['stealth']);
  });

  test('expertise is offered in the skills the background and the species give', () => {
    const rogue = play([
      { type: 'select-class', classId: 'rogue' },
      { type: 'select-background', backgroundId: 'criminal' },
      { type: 'select-species', speciesId: 'human' },
      { type: 'set-species-choice', choiceId: 'skillful', optionId: 'history' },
      { type: 'toggle', field: 'expertiseSkillIds', id: 'history' },
      { type: 'toggle', field: 'expertiseSkillIds', id: 'stealth' },
      { type: 'toggle', field: 'expertiseSkillIds', id: 'arcana' },
    ]);
    expect(rogue.draft.expertiseSkillIds).toEqual(['history', 'stealth']);
  });

  test('tools and masteries follow what the class offers', () => {
    const monk = play([
      { type: 'select-class', classId: 'monk' },
      { type: 'toggle', field: 'toolIds', id: 'dice' },
      { type: 'toggle', field: 'toolIds', id: 'flute' },
      { type: 'toggle', field: 'toolIds', id: 'lute' },
      { type: 'toggle', field: 'masteryIds', id: 'dagger' },
    ]);
    expect(monk.draft.toolIds).toEqual(['flute']);
    expect(monk.draft.masteryIds).toEqual([]);
    const barbarian = play([
      { type: 'select-class', classId: 'barbarian' },
      { type: 'toggle', field: 'masteryIds', id: 'greataxe' },
    ]);
    expect(barbarian.draft.masteryIds).toEqual(['greataxe']);
  });

  test('languages: the standard ones up to the count, others only if the class grants them', () => {
    const picks = (classId: string, ids: string[]) =>
      play([
        { type: 'select-class', classId },
        ...ids.map((id) => ({ type: 'toggle', field: 'languageIds', id }) as const),
      ]).draft.languageIds;
    expect(picks('fighter', ['elvish', 'abyssal', 'dwarvish', 'gnomish'])).toEqual([
      'elvish',
      'dwarvish',
    ]);
    expect(picks('fighter', ['common'])).toEqual([]);
    expect(picks('rogue', ['elvish', 'abyssal', 'celestial', 'dwarvish'])).toEqual([
      'elvish',
      'abyssal',
      'dwarvish',
    ]);
  });
});

describe('ability scores', () => {
  const classed = play([{ type: 'select-class', classId: 'fighter' }]);

  test('the recommended array is used for the class that has one, only for the array', () => {
    const used = play([{ type: 'use-suggested-scores' }], classed).draft;
    expect(baseScores(used, profile)).toEqual({
      str: 15,
      dex: 14,
      con: 13,
      int: 8,
      wis: 10,
      cha: 12,
    });
    expect(play([{ type: 'use-suggested-scores' }]).draft.slots.str).toBeNull();
    const buy = play(
      [{ type: 'set-method', method: 'point-buy' }, { type: 'use-suggested-scores' }],
      classed,
    );
    expect(buy.draft.slots.str).toBeNull();
  });

  test('assigning a score moves it from the ability that had it', () => {
    const draft = draftAfter(
      { type: 'assign-score', abilityId: 'str', slot: 0 },
      { type: 'assign-score', abilityId: 'dex', slot: 0 },
    );
    expect(draft.slots).toEqual({ str: null, dex: 0, con: null, int: null, wis: null, cha: null });
    expect(
      play(
        [{ type: 'assign-score', abilityId: 'dex', slot: null }],
        play([{ type: 'assign-score', abilityId: 'dex', slot: 2 }]),
      ).draft.slots.dex,
    ).toBeNull();
  });

  test('changing the method clears the assignment, and picking the same one keeps it', () => {
    const assigned = play([{ type: 'assign-score', abilityId: 'str', slot: 3 }]);
    expect(play([{ type: 'set-method', method: 'standard-array' }], assigned).draft).toBe(
      assigned.draft,
    );
    expect(play([{ type: 'set-method', method: 'rolled' }], assigned).draft.slots.str).toBeNull();
  });

  test('a point buy moves a step at a time inside the table and the budget', () => {
    const buy = play([{ type: 'set-method', method: 'point-buy' }]);
    const raised = play([{ type: 'adjust-point-buy', abilityId: 'str', direction: 1 }], buy).draft;
    expect(raised.pointBuy.str).toBe(9);
    expect(
      play(
        [{ type: 'adjust-point-buy', abilityId: 'str', direction: -1 }],
        play([{ type: 'adjust-point-buy', abilityId: 'str', direction: 1 }], buy),
      ).draft.pointBuy.str,
    ).toBe(8);
    expect(
      play([{ type: 'adjust-point-buy', abilityId: 'str', direction: -1 }], buy).draft.pointBuy.str,
    ).toBe(8);
  });

  test('a point buy over the budget is blocked and the budget is kept', () => {
    let state = play([{ type: 'set-method', method: 'point-buy' }]);
    const abilities = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const;
    for (const abilityId of abilities) {
      for (let step = 0; step < 7; step += 1) {
        state = play([{ type: 'adjust-point-buy', abilityId, direction: 1 }], state);
      }
    }
    const status = pointBuyStatus(state.draft, profile);
    expect(status.spent).toBeLessThanOrEqual(status.budget);
    expect(status.remaining).toBeGreaterThanOrEqual(0);
    expect(Object.values(status.canRaise).filter(Boolean).length).toBeLessThan(6);
    const refused = play([{ type: 'adjust-point-buy', abilityId: 'cha', direction: 1 }], state);
    expect(status.canRaise.cha).toBe(false);
    expect(refused.draft).toBe(state.draft);
  });

  test('a point buy may spend the whole budget, to the last point', () => {
    const buy = play([{ type: 'set-method', method: 'point-buy' }]);
    const steps = (abilityId: 'str' | 'dex' | 'con') =>
      Array.from(
        { length: 7 },
        () => ({ type: 'adjust-point-buy', abilityId, direction: 1 }) as const,
      );
    const state = play([...steps('str'), ...steps('dex'), ...steps('con')], buy);
    const status = pointBuyStatus(state.draft, profile);
    expect(status.spent).toBe(status.budget);
    expect(status.remaining).toBe(0);
    expect([state.draft.pointBuy.str, state.draft.pointBuy.dex, state.draft.pointBuy.con]).toEqual([
      15, 15, 15,
    ]);
  });

  test('the dice come from the seed of the draft, the same every time', () => {
    const rolled = draftAfter({ type: 'set-method', method: 'rolled' });
    expect(rolledOf(rolled, profile)).toEqual(rolledOf(emptyDraft(SEED, CHARACTER_ID), profile));
    expect(rolledOf(rolled, profile)).not.toEqual(rolledOf({ ...rolled, seed: SEED + 1 }, profile));
    expect(rolledOf(rolled, profile).dice).toHaveLength(6);
    const assigned = play(
      [{ type: 'assign-score', abilityId: 'str', slot: 1 }],
      play([{ type: 'set-method', method: 'rolled' }]),
    );
    expect(baseScores(assigned.draft, profile).str).toBe(rolledOf(rolled, profile).scores[1]);
  });

  test('the background increase: two modes and no repeated ability', () => {
    const soldier = play([{ type: 'select-background', backgroundId: 'soldier' }]);
    const two = play(
      [
        { type: 'set-increase', which: 'plus-two', abilityId: 'str' },
        { type: 'set-increase', which: 'plus-one', abilityId: 'str' },
      ],
      soldier,
    ).draft;
    expect([two.increasePlusTwo, two.increasePlusOne]).toEqual([null, 'str']);
    const swapped = play(
      [{ type: 'set-increase', which: 'plus-two', abilityId: 'str' }],
      play([{ type: 'set-increase', which: 'plus-one', abilityId: 'str' }], soldier),
    ).draft;
    expect([swapped.increasePlusTwo, swapped.increasePlusOne]).toEqual(['str', null]);
    const mode = play(
      [{ type: 'set-increase-mode', mode: 'one-one-one' }],
      play([{ type: 'set-increase', which: 'plus-two', abilityId: 'dex' }], soldier),
    ).draft;
    expect(mode).toMatchObject({
      increaseMode: 'one-one-one',
      increasePlusTwo: null,
      increasePlusOne: null,
    });
    const keep = play(
      [
        { type: 'set-increase', which: 'plus-two', abilityId: 'dex' },
        { type: 'set-increase', which: 'plus-one', abilityId: 'str' },
      ],
      soldier,
    ).draft;
    expect([keep.increasePlusTwo, keep.increasePlusOne]).toEqual(['dex', 'str']);
  });
});

describe('class features and feats', () => {
  const style = { featureId: 'fighter-fighting-style', choiceId: 'style' } as const;

  test('a fighting style is picked among the feats of its category, one at a time', () => {
    const fighter = play([{ type: 'select-class', classId: 'fighter' }]);
    const archery = play([{ ...style, type: 'pick-feature-option', optionId: 'archery' }], fighter);
    expect(archery.draft.featureChoices).toEqual({
      'fighter-fighting-style': { style: ['archery'] },
    });
    const defense = play([{ ...style, type: 'pick-feature-option', optionId: 'defense' }], archery);
    expect(defense.draft.featureChoices['fighter-fighting-style']?.style).toEqual(['defense']);
    expect(
      play([{ ...style, type: 'pick-feature-option', optionId: 'alert' }], fighter).draft,
    ).toBe(fighter.draft);
    expect(
      play([{ ...style, type: 'pick-feature-option', optionId: 'archery' }]).draft.featureChoices,
    ).toEqual({});
    expect(
      play([{ type: 'pick-feature-option', featureId: 'x', choiceId: 'y', optionId: 'z' }], fighter)
        .draft,
    ).toBe(fighter.draft);
  });

  test('options of a feature: one replaces, several up to the count, and only those offered', () => {
    const cleric = play([{ type: 'select-class', classId: 'cleric' }]);
    const order = {
      type: 'pick-feature-option',
      featureId: 'cleric-divine-order',
      choiceId: 'order',
    } as const;
    const protector = play([{ ...order, optionId: 'protector' }], cleric);
    expect(protector.draft.featureChoices['cleric-divine-order']?.order).toEqual(['protector']);
    expect(
      play([{ ...order, optionId: 'protector' }], protector).draft.featureChoices[
        'cleric-divine-order'
      ]?.order,
    ).toEqual([]);
    expect(play([{ ...order, optionId: 'nope' }], cleric).draft).toBe(cleric.draft);
    const warlock = play([{ type: 'select-class', classId: 'warlock' }]);
    const invocation = {
      type: 'pick-feature-option',
      featureId: 'warlock-eldritch-invocations',
      choiceId: 'invocations',
    } as const;
    const first = play([{ ...invocation, optionId: 'pact-of-the-blade' }], warlock);
    expect(first.draft.featureChoices['warlock-eldritch-invocations']?.invocations).toEqual([
      'pact-of-the-blade',
    ]);
  });

  test('feats that give picks: list, ability and the picks themselves with their limits', () => {
    const sage = play([{ type: 'select-background', backgroundId: 'sage' }]);
    const list = play(
      [{ type: 'set-feat-field', source: 'background', field: 'listClassId', value: 'wizard' }],
      sage,
    );
    expect(list.draft).toBe(sage.draft);
    const picked = play(
      [
        { type: 'toggle-feat-pick', source: 'background', field: 'cantripIds', id: 'fire-bolt' },
        { type: 'toggle-feat-pick', source: 'background', field: 'cantripIds', id: 'light' },
        { type: 'toggle-feat-pick', source: 'background', field: 'cantripIds', id: 'mage-hand' },
        { type: 'toggle-feat-pick', source: 'background', field: 'spellIds', id: 'shield' },
        { type: 'toggle-feat-pick', source: 'background', field: 'spellIds', id: 'sleep' },
      ],
      sage,
    ).draft.backgroundFeat;
    expect(picked.cantripIds).toEqual(['fire-bolt', 'light']);
    expect(picked.spellIds).toEqual(['shield']);
    const again = play(
      [{ type: 'toggle-feat-pick', source: 'background', field: 'cantripIds', id: 'light' }],
      play(
        [{ type: 'toggle-feat-pick', source: 'background', field: 'cantripIds', id: 'light' }],
        sage,
      ),
    );
    expect(again.draft.backgroundFeat.cantripIds).toEqual([]);
    const cleared = play(
      [{ type: 'set-feat-field', source: 'species', field: 'listClassId', value: 'druid' }],
      play([
        { type: 'select-species', speciesId: 'human' },
        { type: 'set-species-choice', choiceId: 'versatile', optionId: 'magic-initiate' },
        { type: 'set-feat-field', source: 'species', field: 'listClassId', value: 'cleric' },
        { type: 'toggle-feat-pick', source: 'species', field: 'cantripIds', id: 'guidance' },
        { type: 'set-feat-field', source: 'species', field: 'abilityId', value: 'wis' },
      ]),
    );
    expect(cleared.draft.speciesFeat).toMatchObject({
      listClassId: 'druid',
      abilityId: 'wis',
      cantripIds: [],
    });
  });

  test('skilled counts skills and tools together; a feat that is not there takes no picks', () => {
    const skilled = play([
      { type: 'select-species', speciesId: 'human' },
      { type: 'set-species-choice', choiceId: 'versatile', optionId: 'skilled' },
      { type: 'toggle-feat-pick', source: 'species', field: 'skillIds', id: 'arcana' },
      { type: 'toggle-feat-pick', source: 'species', field: 'skillIds', id: 'history' },
      { type: 'toggle-feat-pick', source: 'species', field: 'toolIds', id: 'dice' },
      { type: 'toggle-feat-pick', source: 'species', field: 'toolIds', id: 'flute' },
    ]);
    expect(skilled.draft.speciesFeat.skillIds).toEqual(['arcana', 'history']);
    expect(skilled.draft.speciesFeat.toolIds).toEqual(['dice']);
    const alert = play(
      [
        { type: 'set-species-choice', choiceId: 'versatile', optionId: 'alert' },
        { type: 'toggle-feat-pick', source: 'species', field: 'skillIds', id: 'arcana' },
      ],
      skilled,
    );
    expect(alert.draft.speciesFeat.skillIds).toEqual([]);
    expect(
      play([{ type: 'toggle-feat-pick', source: 'background', field: 'skillIds', id: 'arcana' }])
        .draft.backgroundFeat.skillIds,
    ).toEqual([]);
  });
});

describe('equipment', () => {
  const base = play([
    { type: 'select-class', classId: 'fighter' },
    { type: 'select-background', backgroundId: 'soldier' },
  ]);

  test('packages are only those of the class and the background', () => {
    const chosen = play(
      [
        { type: 'set-package', which: 'class', id: 'c' },
        { type: 'set-package', which: 'background', id: 'b' },
      ],
      base,
    ).draft;
    expect([chosen.classPackageId, chosen.backgroundPackageId]).toEqual(['c', 'b']);
    expect(play([{ type: 'set-package', which: 'class', id: 'zzz' }], base).draft).toBe(base.draft);
    expect(play([{ type: 'set-package', which: 'background', id: 'c' }], base).draft).toBe(
      base.draft,
    );
    expect(
      play([{ type: 'set-package', which: 'class', id: 'a' }]).draft.classPackageId,
    ).toBeNull();
  });

  test('the item of a category must belong to it, and the tool of the background follows it both ways', () => {
    expect(
      play([{ type: 'set-category-item', categoryId: 'gaming-sets', itemId: 'flute' }], base).draft,
    ).toBe(base.draft);
    const byCategory = play(
      [{ type: 'set-category-item', categoryId: 'gaming-sets', itemId: 'dragonchess' }],
      base,
    ).draft;
    expect(byCategory).toMatchObject({
      backgroundToolId: 'dragonchess',
      categoryItems: { 'gaming-sets': 'dragonchess' },
    });
    const byTool = play([{ type: 'set-background-tool', itemId: 'dice' }], base).draft;
    expect(byTool).toMatchObject({
      backgroundToolId: 'dice',
      categoryItems: { 'gaming-sets': 'dice' },
    });
    expect(
      play(
        [{ type: 'set-background-tool', itemId: null }],
        play([{ type: 'set-background-tool', itemId: 'dice' }], base),
      ).draft.backgroundToolId,
    ).toBeNull();
    const other = play(
      [{ type: 'set-category-item', categoryId: 'holy-symbols', itemId: 'amulet' }],
      base,
    ).draft;
    expect(other.backgroundToolId).toBeNull();
    const sage = play([
      { type: 'select-background', backgroundId: 'sage' },
      { type: 'set-background-tool', itemId: 'dice' },
    ]);
    expect(sage.draft.categoryItems).toEqual({});
  });

  test('buying is limited by the coins of the packages, in bundles, and giving back returns them', () => {
    const rich = play(
      [
        { type: 'set-package', which: 'class', id: 'c' },
        { type: 'set-package', which: 'background', id: 'b' },
      ],
      base,
    );
    const bought = play(
      [
        { type: 'buy', itemId: 'arrows' },
        { type: 'buy', itemId: 'arrows' },
        { type: 'buy', itemId: 'rope' },
      ],
      rich,
    ).draft;
    expect(bought.purchases).toEqual([
      { itemId: 'arrows', quantity: 40 },
      { itemId: 'rope', quantity: 1 },
    ]);
    const returned = play(
      [
        { type: 'return', itemId: 'arrows' },
        { type: 'return', itemId: 'rope' },
      ],
      play(
        [
          { type: 'buy', itemId: 'arrows' },
          { type: 'buy', itemId: 'arrows' },
          { type: 'buy', itemId: 'rope' },
        ],
        rich,
      ),
    ).draft;
    expect(returned.purchases).toEqual([{ itemId: 'arrows', quantity: 20 }]);
    const poor = play([{ type: 'buy', itemId: 'arrows' }], base);
    expect(poor.draft.purchases).toEqual([]);
    expect(play([{ type: 'buy', itemId: 'nothing' }], rich).draft).toBe(rich.draft);
    expect(play([{ type: 'return', itemId: 'rope' }], rich).draft).toBe(rich.draft);
    expect(play([{ type: 'return', itemId: 'nothing' }], rich).draft).toBe(rich.draft);
    const spendAll = play(
      Array.from({ length: 12 }, () => ({ type: 'buy', itemId: 'chain-mail' }) as const),
      rich,
    );
    expect(spendAll.draft.purchases[0]?.quantity).toBeLessThan(12);
    const penniless = play(
      Array.from({ length: 400 }, () => ({ type: 'buy', itemId: 'rope' }) as const),
      rich,
    );
    const packages = packagesOf(
      chosenPackages(
        penniless.draft,
        classOf(profile, 'fighter'),
        backgroundOf(profile, 'soldier'),
      ),
    );
    expect(remainingOf(penniless.draft, packages, profile)).toBe(0);
  });
});

describe('spells', () => {
  const wizard = play([
    { type: 'select-class', classId: 'wizard' },
    { type: 'select-species', speciesId: 'dwarf' },
    { type: 'select-background', backgroundId: 'criminal' },
  ]);

  test('spells are picked from the list of the class up to its limits', () => {
    const cantrips = play(
      ['fire-bolt', 'light', 'mage-hand', 'prestidigitation', 'guidance'].map(
        (id) => ({ type: 'toggle-spell', list: 'cantripIds', id }) as const,
      ),
      wizard,
    ).draft.spells.cantripIds;
    expect(cantrips).toEqual(['fire-bolt', 'light', 'mage-hand']);
    const refused = play(
      [
        { type: 'toggle-spell', list: 'cantripIds', id: 'magic-missile' },
        { type: 'toggle-spell', list: 'preparedIds', id: 'shield' },
      ],
      wizard,
    ).draft.spells;
    expect(refused).toEqual({ cantripIds: [], preparedIds: [], spellbookIds: [] });
  });

  test('prepared spells of a spellbook come from it, and leaving the book unprepares them', () => {
    const booked = play(
      [
        { type: 'toggle-spell', list: 'spellbookIds', id: 'shield' },
        { type: 'toggle-spell', list: 'preparedIds', id: 'shield' },
        { type: 'toggle-spell', list: 'preparedIds', id: 'sleep' },
      ],
      wizard,
    ).draft.spells;
    expect(booked).toMatchObject({ spellbookIds: ['shield'], preparedIds: ['shield'] });
    const out = play(
      [{ type: 'toggle-spell', list: 'spellbookIds', id: 'shield' }],
      play(
        [
          { type: 'toggle-spell', list: 'spellbookIds', id: 'shield' },
          { type: 'toggle-spell', list: 'preparedIds', id: 'shield' },
        ],
        wizard,
      ),
    ).draft.spells;
    expect(out).toEqual({ cantripIds: [], preparedIds: [], spellbookIds: [] });
    const unprepared = play(
      [{ type: 'toggle-spell', list: 'preparedIds', id: 'shield' }],
      play(
        [
          { type: 'toggle-spell', list: 'spellbookIds', id: 'shield' },
          { type: 'toggle-spell', list: 'preparedIds', id: 'shield' },
        ],
        wizard,
      ),
    ).draft.spells;
    expect(unprepared).toMatchObject({ spellbookIds: ['shield'], preparedIds: [] });
  });

  test('a class without a spellbook prepares from its list, and one that does not cast takes none', () => {
    const cleric = play([
      { type: 'select-class', classId: 'cleric' },
      { type: 'select-species', speciesId: 'dwarf' },
      { type: 'select-background', backgroundId: 'criminal' },
      { type: 'toggle-spell', list: 'preparedIds', id: 'bless' },
      { type: 'toggle-spell', list: 'spellbookIds', id: 'bless' },
      { type: 'toggle-spell', list: 'preparedIds', id: 'fireball' },
    ]);
    expect(cleric.draft.spells).toEqual({
      cantripIds: [],
      preparedIds: ['bless'],
      spellbookIds: [],
    });
    const fighter = play([
      { type: 'select-class', classId: 'fighter' },
      { type: 'select-species', speciesId: 'dwarf' },
      { type: 'select-background', backgroundId: 'criminal' },
      { type: 'toggle-spell', list: 'cantripIds', id: 'light' },
    ]);
    expect(fighter.draft.spells.cantripIds).toEqual([]);
    expect(
      play([{ type: 'toggle-spell', list: 'cantripIds', id: 'light' }]).draft.spells.cantripIds,
    ).toEqual([]);
  });
});

describe('the reducer is pure', () => {
  test('it never changes the state it is given', () => {
    const state = freshState();
    const frozen = JSON.stringify(state);
    createWizardReducer(profile)(state, { type: 'select-class', classId: 'wizard' });
    expect(JSON.stringify(state)).toBe(frozen);
  });

  test('the whole wizard played twice gives the same draft', () => {
    expect(play(wizardActions)).toEqual(play(wizardActions));
  });
});

describe('what a change of origin takes away is told, not hidden', () => {
  test('a new class names what it cleared, and keeps what the background chose', () => {
    const full = play([
      ...fighterActions,
      { type: 'set-category-item', categoryId: 'gaming-sets', itemId: 'dice' },
    ]);
    const wizard = play([{ type: 'select-class', classId: 'wizard' }], full);
    expect(wizard.cleared?.cause).toBe('class');
    expect(wizard.cleared?.fields).toEqual(
      expect.arrayContaining(['habilidades', 'maestrías con armas']),
    );
    expect(wizard.cleared?.fields).not.toContain('herramienta del trasfondo');
    expect(wizard.draft.categoryItems).toEqual(full.draft.categoryItems);
    expect(wizard.draft.backgroundToolId).toBe(full.draft.backgroundToolId);
  });

  test('nothing is told when nothing was held, and moving between steps forgets the notice', () => {
    expect(play([{ type: 'select-class', classId: 'fighter' }]).cleared).toBeNull();
    const told = play([{ type: 'select-species', speciesId: 'elf' }], play(fighterActions));
    expect(told.cleared?.cause).toBe('species');
    expect(play([{ type: 'go', step: 'origin' }], told).cleared).toBeNull();
  });

  test('a new background names what it cleared; an unknown one changes nothing', () => {
    const full = play(fighterActions);
    const sage = play([{ type: 'select-background', backgroundId: 'sage' }], full);
    expect(sage.cleared?.cause).toBe('background');
    expect(sage.cleared?.fields).toContain('herramienta del trasfondo');
    expect(play([{ type: 'select-background', backgroundId: 'nope' }], full).draft).toBe(
      full.draft,
    );
    expect(play([{ type: 'select-class', classId: 'nope' }], full).draft).toBe(full.draft);
    expect(play([{ type: 'select-species', speciesId: 'nope' }], full).draft).toBe(full.draft);
  });
});

describe('feats whose data asks for less', () => {
  const skilledTaker = [
    { type: 'select-species', speciesId: 'human' },
    { type: 'set-species-choice', choiceId: 'versatile', optionId: 'skilled' },
  ] as const;
  const withSkilled = (choices: object) => ({
    ...profile,
    feats: profile.feats.map((feat) =>
      feat.id === 'skilled' ? { ...feat, choices: { ...feat.choices, ...choices } } : feat,
    ),
  });
  const playOn = (on: typeof profile, actions: Parameters<typeof play>[0]) =>
    actions.reduce(createWizardReducer(on), play([]));

  test('a feat that asks for no skills and no tools offers none', () => {
    const none = withSkilled({ skills: false, toolCategoryId: null }) as typeof profile;
    const state = playOn(none, [
      ...skilledTaker,
      { type: 'toggle-feat-pick', source: 'species', field: 'skillIds', id: 'arcana' },
      { type: 'toggle-feat-pick', source: 'species', field: 'toolIds', id: 'dice' },
    ]);
    expect(state.draft.speciesFeat).toMatchObject({ skillIds: [], toolIds: [] });
  });

  test('a pick of a kind a proficiencies feat does not have is refused', () => {
    const state = play([
      ...skilledTaker,
      { type: 'toggle-feat-pick', source: 'species', field: 'cantripIds', id: 'light' },
    ]);
    expect(state.draft.speciesFeat.cantripIds).toEqual([]);
  });

  test('an ability the feat does not offer is refused, and a feat that is not there takes none', () => {
    const sage = play([{ type: 'select-background', backgroundId: 'sage' }]);
    const refused = play(
      [{ type: 'set-feat-field', source: 'background', field: 'abilityId', value: 'str' }],
      sage,
    );
    expect(refused.draft).toBe(sage.draft);
    const absent = play(
      [{ type: 'set-feat-field', source: 'species', field: 'abilityId', value: 'int' }],
      sage,
    );
    expect(absent.draft).toBe(sage.draft);
  });
});

describe('the id of the character', () => {
  test('it is replaced as given and nothing else changes', () => {
    const before = play(fighterActions);
    const after = play(
      [{ type: 'set-character-id', characterId: '7a6f3d6e-6a0b-4a6e-9f55-0b6f1d6f3c11' }],
      before,
    );
    expect(after.draft).toEqual({
      ...before.draft,
      characterId: '7a6f3d6e-6a0b-4a6e-9f55-0b6f1d6f3c11',
    });
    expect(after.cleared).toBeNull();
  });
});

describe('what a pick keeps and what it takes away', () => {
  const reduce = createWizardReducer(profile);
  const stateOf = (draft: WizardDraft, actions: Parameters<typeof play>[0] = []) =>
    play(actions, { ...freshState(), draft });
  const base = draftAfter(
    { type: 'select-class', classId: 'cleric' },
    { type: 'select-species', speciesId: 'human' },
    { type: 'select-background', backgroundId: 'acolyte' },
  );

  test('taking one pick off a list leaves the others', () => {
    const state = play([
      { type: 'select-class', classId: 'fighter' },
      { type: 'toggle', field: 'skillIds', id: 'acrobatics' },
      { type: 'toggle', field: 'skillIds', id: 'history' },
      { type: 'toggle', field: 'skillIds', id: 'acrobatics' },
    ]);
    expect(state.draft.skillIds).toEqual(['history']);
  });

  test('taking a tool off does not touch the expertise that shares its id', () => {
    const monk = play([{ type: 'select-class', classId: 'monk' }]).draft;
    const state = play([{ type: 'toggle', field: 'toolIds', id: 'flute' }], {
      ...freshState(),
      draft: { ...monk, toolIds: ['flute'], expertiseSkillIds: ['flute'] },
    });
    expect(state.draft.toolIds).toEqual([]);
    expect(state.draft.expertiseSkillIds).toEqual(['flute']);
  });

  describe('the items picked from a category when the class changes', () => {
    const items = {
      'holy-symbols': 'amulet',
      'musical-instruments': 'lute',
      'gaming-sets': 'dice',
    };

    test('stay when the background still asks for the category, and when no class asked for it', () => {
      const draft = { ...base, categoryItems: items };
      const state = stateOf(draft, [{ type: 'select-class', classId: 'fighter' }]);
      expect(state.draft.categoryItems).toEqual(items);
    });

    test('go when only the class asked for the category', () => {
      const soldier = draftAfter(
        { type: 'select-class', classId: 'cleric' },
        { type: 'select-species', speciesId: 'human' },
        { type: 'select-background', backgroundId: 'soldier' },
      );
      const state = stateOf({ ...soldier, categoryItems: items }, [
        { type: 'select-class', classId: 'fighter' },
      ]);
      expect(state.draft.categoryItems).toEqual({
        'musical-instruments': 'lute',
        'gaming-sets': 'dice',
      });
    });

    test('go with the background when only it asked for the category', () => {
      const soldier = draftAfter(
        { type: 'select-class', classId: 'fighter' },
        { type: 'select-species', speciesId: 'human' },
        { type: 'select-background', backgroundId: 'soldier' },
      );
      const state = stateOf({ ...soldier, categoryItems: items }, [
        { type: 'select-background', backgroundId: 'criminal' },
      ]);
      expect(state.draft.categoryItems).toEqual({
        'holy-symbols': 'amulet',
        'musical-instruments': 'lute',
      });
    });
  });

  test('picking the species it already has changes nothing', () => {
    const draft = draftAfter(
      { type: 'select-species', speciesId: 'human' },
      { type: 'set-species-choice', choiceId: 'skillful', optionId: 'stealth' },
    );
    expect(reduce(stateOf(draft), { type: 'select-species', speciesId: 'human' }).draft).toBe(
      draft,
    );
  });

  test('the ability of the species spells is set only by a species that gives spells and to an ability it may use', () => {
    const set = (speciesId: string, abilityId: 'str' | 'int' | 'wis') =>
      draftAfter({ type: 'select-species', speciesId }, { type: 'set-species-ability', abilityId })
        .speciesAbility;
    expect(set('human', 'int')).toBeNull();
    expect(set('tiefling', 'str')).toBeNull();
    expect(set('tiefling', 'wis')).toBe('wis');
  });

  test('a +1 stays while a +2 is set on another ability, and goes when it is the same', () => {
    const draft = draftAfter(
      { type: 'set-increase', which: 'plus-one', abilityId: 'con' },
      { type: 'set-increase', which: 'plus-two', abilityId: 'str' },
    );
    expect(draft.increasePlusOne).toBe('con');
    expect(draft.increasePlusTwo).toBe('str');
    const same = reduce(stateOf(draft), {
      type: 'set-increase',
      which: 'plus-two',
      abilityId: 'con',
    }).draft;
    expect(same.increasePlusOne).toBeNull();
    expect(same.increasePlusTwo).toBe('con');
  });

  test('a tool of the background is set without a category pick when it is cleared', () => {
    const soldier = draftAfter(
      { type: 'select-class', classId: 'fighter' },
      { type: 'select-background', backgroundId: 'soldier' },
    );
    const cleared = reduce(stateOf(soldier), { type: 'set-background-tool', itemId: null }).draft;
    expect(cleared.categoryItems).toEqual({});
    expect(cleared.backgroundToolId).toBeNull();
    const given = reduce(stateOf(soldier), { type: 'set-background-tool', itemId: 'dice' }).draft;
    expect(given.categoryItems).toEqual({ 'gaming-sets': 'dice' });
  });
});

describe('the feature choices that name the wrong thing', () => {
  const fighter = draftAfter({ type: 'select-class', classId: 'fighter' });
  const pick = (featureId: string, choiceId: string) =>
    play([{ type: 'pick-feature-option', featureId, choiceId, optionId: 'archery' }], {
      ...freshState(),
      draft: fighter,
    }).draft;

  test('are ignored when the feature or the choice is not one of the class', () => {
    expect(pick('other-feature', 'style')).toBe(fighter);
    expect(pick('fighter-fighting-style', 'other-choice')).toBe(fighter);
    expect(pick('other-feature', 'other-choice')).toBe(fighter);
  });

  test('a choice of one replaces the pick it had', () => {
    const state = play([
      { type: 'select-class', classId: 'cleric' },
      {
        type: 'pick-feature-option',
        featureId: 'cleric-divine-order',
        choiceId: 'order',
        optionId: 'protector',
      },
      {
        type: 'pick-feature-option',
        featureId: 'cleric-divine-order',
        choiceId: 'order',
        optionId: 'thaumaturge',
      },
    ]);
    expect(state.draft.featureChoices).toEqual({
      'cleric-divine-order': { order: ['thaumaturge'] },
    });
  });
});

describe('the picks of the origin feats', () => {
  const reduce = createWizardReducer(profile);
  const skilled = draftAfter(
    { type: 'select-class', classId: 'fighter' },
    { type: 'select-species', speciesId: 'human' },
    { type: 'select-background', backgroundId: 'sage' },
    { type: 'set-species-choice', choiceId: 'versatile', optionId: 'skilled' },
  );
  const run = (draft: WizardDraft, action: WizardAction) =>
    reduce({ ...freshState(), draft }, action).draft;
  const tools = profile.items
    .filter(({ categories }) => categories.includes('tools'))
    .map(({ id }) => id);

  test('go to the feat of the source they name', () => {
    const draft = run(skilled, {
      type: 'toggle-feat-pick',
      source: 'species',
      field: 'skillIds',
      id: 'arcana',
    });
    expect(draft.speciesFeat.skillIds).toEqual(['arcana']);
    expect(draft.backgroundFeat.skillIds).toEqual([]);
  });

  test('a skill, or a tool of the category, is offered; a tool is not a skill', () => {
    const pick = (field: 'skillIds' | 'toolIds' | 'cantripIds', id: string) =>
      run(skilled, { type: 'toggle-feat-pick', source: 'species', field, id }).speciesFeat;
    expect(pick('toolIds', tools[0] as string).toolIds).toEqual([tools[0]]);
    expect(pick('toolIds', 'arcana').toolIds).toEqual([]);
    expect(pick('skillIds', tools[0] as string).skillIds).toEqual([]);
    expect(pick('cantripIds', tools[0] as string).cantripIds).toEqual([]);
    expect(pick('cantripIds', 'arcana').cantripIds).toEqual([]);
  });

  test('a skill is not offered by a feat that allows none', () => {
    const noSkills: RuleProfile = {
      ...profile,
      feats: profile.feats.map((feat) =>
        feat.id === 'skilled' && feat.choices?.kind === 'proficiencies'
          ? { ...feat, choices: { ...feat.choices, skills: false } }
          : feat,
      ),
    };
    const draft = createWizardReducer(noSkills)(
      { ...freshState(), draft: skilled },
      { type: 'toggle-feat-pick', source: 'species', field: 'skillIds', id: 'arcana' },
    ).draft;
    expect(draft.speciesFeat.skillIds).toEqual([]);
  });

  test('a feat that picks skills ignores the fields of spells for its list', () => {
    expect(
      run(skilled, {
        type: 'set-feat-field',
        source: 'species',
        field: 'abilityId',
        value: 'int',
      }),
    ).toBe(skilled);
    expect(
      run(skilled, {
        type: 'set-feat-field',
        source: 'species',
        field: 'listClassId',
        value: 'wizard',
      }),
    ).toBe(skilled);
  });

  describe('of spells', () => {
    const sage = draftAfter(
      { type: 'select-class', classId: 'fighter' },
      { type: 'select-species', speciesId: 'human' },
      { type: 'select-background', backgroundId: 'sage' },
    );
    const pick = (draft: WizardDraft, field: 'cantripIds' | 'spellIds' | 'skillIds', id: string) =>
      run(draft, { type: 'toggle-feat-pick', source: 'background', field, id }).backgroundFeat;

    test('wait for the list before offering anything', () => {
      const unlisted = { ...sage, backgroundFeat: { ...sage.backgroundFeat, listClassId: null } };
      expect(pick(unlisted, 'cantripIds', 'fire-bolt').cantripIds).toEqual([]);
      expect(pick(unlisted, 'spellIds', 'shield').spellIds).toEqual([]);
    });

    test('offer cantrips for the cantrips and spells for the spells, and nothing for the rest', () => {
      expect(pick(sage, 'cantripIds', 'fire-bolt').cantripIds).toEqual(['fire-bolt']);
      expect(pick(sage, 'cantripIds', 'shield').cantripIds).toEqual([]);
      expect(pick(sage, 'spellIds', 'shield').spellIds).toEqual(['shield']);
      expect(pick(sage, 'spellIds', 'fire-bolt').spellIds).toEqual([]);
      expect(pick(sage, 'skillIds', 'shield').skillIds).toEqual([]);
      expect(pick(sage, 'skillIds', 'arcana').skillIds).toEqual([]);
    });

    test('changing the list takes the cantrips and the spells away', () => {
      const initiate = draftAfter(
        { type: 'select-class', classId: 'fighter' },
        { type: 'select-species', speciesId: 'human' },
        { type: 'select-background', backgroundId: 'soldier' },
        { type: 'set-species-choice', choiceId: 'versatile', optionId: 'magic-initiate' },
        { type: 'set-feat-field', source: 'species', field: 'listClassId', value: 'cleric' },
      );
      const picked = {
        ...initiate,
        speciesFeat: { ...initiate.speciesFeat, cantripIds: ['light'], spellIds: ['bless'] },
      };
      const change = (value: string) =>
        run(picked, { type: 'set-feat-field', source: 'species', field: 'listClassId', value });
      expect(change('wizard').speciesFeat).toEqual({
        ...picked.speciesFeat,
        listClassId: 'wizard',
        cantripIds: [],
        spellIds: [],
      });
      expect(change('cleric')).toBe(picked);
      expect(change('bard')).toBe(picked);
    });
  });
});

describe('purchases and spells that are not what they seem', () => {
  const reduce = createWizardReducer(profile);
  const run = (draft: WizardDraft, action: WizardAction, on: RuleProfile = profile) =>
    createWizardReducer(on)({ ...freshState(), draft }, action).draft;
  const rich = draftAfter(
    { type: 'select-class', classId: 'fighter' },
    { type: 'select-species', speciesId: 'human' },
    { type: 'select-background', backgroundId: 'soldier' },
    { type: 'set-package', which: 'class', id: 'c' },
  );

  test('buying one more of an item leaves the other purchases alone', () => {
    const bought = ['rope', 'torch', 'rope'].reduce(
      (state, itemId) => reduce(state, { type: 'buy', itemId }),
      { ...freshState(), draft: rich },
    );
    const quantities = Object.fromEntries(
      bought.draft.purchases.map(({ itemId, quantity }) => [itemId, quantity]),
    );
    const rope = profile.items.find(({ id }) => id === 'rope');
    const torch = profile.items.find(({ id }) => id === 'torch');
    expect(quantities).toEqual({
      rope: (rope?.bundleSize as number) * 2,
      torch: torch?.bundleSize,
    });
  });

  test('an item that is not sold cannot be bought', () => {
    const free: Item = { ...(profile.items[0] as Item), id: 'free-thing', cost: null };
    const withFree: RuleProfile = { ...profile, items: [...profile.items, free] };
    expect(run(rich, { type: 'buy', itemId: 'free-thing' }, withFree)).toBe(rich);
    expect(run(rich, { type: 'buy', itemId: 'nothing' })).toBe(rich);
  });

  test('giving back an item the profile does not know changes nothing', () => {
    const odd = { ...rich, purchases: [{ itemId: 'ghost', quantity: 1 }] };
    expect(run(odd, { type: 'return', itemId: 'ghost' })).toBe(odd);
  });

  test('taking a cantrip off leaves the prepared spell with the same id', () => {
    const wizard = draftAfter(...wizardActions.slice(0, 3));
    const odd = {
      ...wizard,
      spells: { cantripIds: ['shield'], preparedIds: ['shield'], spellbookIds: [] },
    };
    expect(run(odd, { type: 'toggle-spell', list: 'cantripIds', id: 'shield' }).spells).toEqual({
      cantripIds: [],
      preparedIds: ['shield'],
      spellbookIds: [],
    });
    expect(run(odd, { type: 'toggle-spell', list: 'preparedIds', id: 'shield' }).spells).toEqual({
      cantripIds: ['shield'],
      preparedIds: [],
      spellbookIds: [],
    });
  });

  test('a list that the class does not keep takes none', () => {
    const cleric = draftAfter(
      { type: 'select-class', classId: 'cleric' },
      { type: 'select-species', speciesId: 'human' },
      { type: 'select-background', backgroundId: 'soldier' },
    );
    expect(run(cleric, { type: 'toggle-spell', list: 'spellbookIds', id: 'bless' })).toBe(cleric);
    expect(run(cleric, { type: 'toggle-spell', list: 'preparedIds', id: 'bless' }).spells).toEqual({
      cantripIds: [],
      preparedIds: ['bless'],
      spellbookIds: [],
    });
  });
});

describe('a choice of several options', () => {
  const warlockProfile: RuleProfile = {
    ...profile,
    classes: profile.classes.map((klass) =>
      klass.id === 'warlock'
        ? {
            ...klass,
            features: klass.features.map((feature) =>
              feature.id === 'warlock-eldritch-invocations'
                ? {
                    ...feature,
                    choices: feature.choices.map((choice) =>
                      choice.kind === 'options'
                        ? { ...choice, count: 2, countProgressionId: null }
                        : choice,
                    ),
                  }
                : feature,
            ),
          }
        : klass,
    ),
  };

  test('keeps the picks in the order they came, without anything else', () => {
    const pick = (optionId: string): WizardAction => ({
      type: 'pick-feature-option',
      featureId: 'warlock-eldritch-invocations',
      choiceId: 'invocations',
      optionId,
    });
    const state = [
      pick('pact-of-the-chain'),
      pick('pact-of-the-blade'),
      pick('pact-of-the-tome'),
    ].reduce(
      createWizardReducer(warlockProfile),
      play([{ type: 'select-class', classId: 'warlock' }]),
    );
    expect(state.draft.featureChoices).toEqual({
      'warlock-eldritch-invocations': { invocations: ['pact-of-the-chain', 'pact-of-the-blade'] },
    });
  });
});

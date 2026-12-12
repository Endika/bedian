import { describe, expect, test } from 'vitest';
import {
  definitionOf,
  featureNameOf,
  heldPicks,
  picksOf,
  requestKey,
  requestsFor,
  requestView,
  standingPicks,
} from '../../../../src/application/character/levelUp/requests';
import type {
  ClassAdvancementOption,
  FeatureChoiceRequest,
} from '../../../../src/domain/character/Advancement';
import { levelUpOptions } from '../../../../src/domain/character/levelUp';
import {
  MechanicsRegistry,
  srdMechanics,
} from '../../../../src/domain/mechanics/MechanicsRegistry';
import { fighterAt, wizardAt } from '../../../domain/character/levelUpFixtures';
import { sharedProfile } from '../../../fakes/fakeProfiles';

const profile = await sharedProfile();
const optionFor = (character: Parameters<typeof levelUpOptions>[0], classId: string) =>
  levelUpOptions(character, profile).classes.find(
    (o) => o.classId === classId,
  ) as ClassAdvancementOption;

describe('requests', () => {
  const fighter3 = fighterAt(3, 2700);
  const option = optionFor(fighter3, 'fighter');
  const request = option.featureChoices[0] as FeatureChoiceRequest;

  test('a key joins the feature and the choice', () => {
    expect(requestKey(request)).toBe('fighter-ability-score-improvement.feat');
  });

  test('the requests of a level are those of the class, and of the subclass once it is picked', () => {
    expect(requestsFor(option, null)).toStrictEqual(option.featureChoices);
    expect(requestsFor(option, 'nonexistent')).toStrictEqual(option.featureChoices);
    const withSub = {
      ...option,
      subclasses: option.subclasses.map((s) => ({ ...s, featureChoices: [request] })),
    };
    expect(requestsFor(withSub, 'champion')).toStrictEqual([...option.featureChoices, request]);
    expect(requestsFor(withSub, null)).toStrictEqual(option.featureChoices);
  });

  test('the picks of a request', () => {
    const picks = {
      [request.featureId]: { [request.choice.id]: ['tough'], other: ['x'] },
      g: { [request.choice.id]: ['y'] },
    };
    expect(picksOf(picks, request)).toStrictEqual(['tough']);
    expect(picksOf({}, request)).toStrictEqual([]);
  });

  test('what the character holds is the start of the picks, and only for options', () => {
    const cleric = optionFor(wizardAt(1, 300), 'cleric');
    expect(heldPicks(wizardAt(1, 300), cleric)).toStrictEqual({});
    const held = wizardAt(1, 300, {
      classFeatureChoices: { 'cleric-divine-order': { order: ['protector'] } },
    });
    expect(heldPicks(held, cleric)).toStrictEqual({
      'cleric-divine-order': { order: ['protector'] },
    });
    expect(heldPicks(fighter3, option)).toStrictEqual({});
  });

  test('picks that no request stands behind are dropped', () => {
    const picks = { [request.featureId]: { [request.choice.id]: ['tough'] }, old: { c: ['x'] } };
    expect(standingPicks([request], picks)).toStrictEqual({
      [request.featureId]: { [request.choice.id]: ['tough'] },
    });
    expect(standingPicks([request], {})).toStrictEqual({
      [request.featureId]: { [request.choice.id]: [] },
    });
    expect(standingPicks([], picks)).toStrictEqual({});
  });

  test('the picks of each feature stay with it', () => {
    const second = { ...request, featureId: 'second', choice: { ...request.choice, id: 'other' } };
    const picks = {
      [request.featureId]: { [request.choice.id]: ['tough'] },
      second: { other: ['x'] },
    };
    expect(standingPicks([request, second], picks)).toStrictEqual(picks);
  });

  test('only the options the character holds for each request are kept, and none for a feat', () => {
    const cleric = optionFor(wizardAt(1, 300), 'cleric');
    const held = wizardAt(1, 300, {
      classFeatureChoices: {
        'cleric-divine-order': { order: ['protector'], other: ['x'] },
        'other-feature': { order: ['y'] },
      },
    });
    expect(heldPicks(held, cleric)).toStrictEqual({
      'cleric-divine-order': { order: ['protector'] },
    });
    const feat = { [request.featureId]: { [request.choice.id]: ['tough'] } };
    expect(heldPicks(wizardAt(1, 300, { classFeatureChoices: feat }), option)).toStrictEqual({});
  });
});

describe('what each kind of request offers', () => {
  test('a feat request offers the feats of the level, apart from those with choices of their own', () => {
    const fighter = fighterAt(3, 2700);
    const option = optionFor(fighter, 'fighter');
    const view = requestView(
      option.featureChoices[0] as FeatureChoiceRequest,
      option,
      fighter,
      profile,
      {},
    );
    expect(view.kind).toBe('feat');
    if (view.kind !== 'feat') return;
    const ids = view.feats.map(({ id }) => id);
    expect(ids).toContain('ability-score-improvement');
    expect(ids).not.toContain('magic-initiate');
    expect(ids).not.toContain('skilled');
    expect(view.alternatives).toStrictEqual([]);
  });

  test('an options request offers what the level allows', () => {
    const wizard = wizardAt(1, 300);
    const option = optionFor(wizard, 'cleric');
    const view = requestView(
      option.featureChoices[0] as FeatureChoiceRequest,
      option,
      wizard,
      profile,
      {},
    );
    expect(view.kind).toBe('options');
    if (view.kind !== 'options') return;
    expect(view.options.map(({ id }) => id)).toStrictEqual(['protector', 'thaumaturge']);
  });

  test('an expertise request offers the skills the character is trained in and not expert yet', () => {
    const rogue = fighterAt(1, 300);
    const option = optionFor(rogue, 'rogue');
    const request = option.featureChoices.find(
      ({ choice }) => choice.kind === 'skill',
    ) as FeatureChoiceRequest;
    const view = requestView(request, option, rogue, profile, {});
    expect(view.kind).toBe('skill');
    if (view.kind !== 'skill') return;
    expect(view.offered.length).toBeGreaterThan(0);
    for (const id of rogue.proficiencies.expertiseSkillIds) expect(view.offered).not.toContain(id);
  });

  test('a language request offers the languages not known yet', () => {
    const rogue = fighterAt(1, 300);
    const option = optionFor(rogue, 'rogue');
    const request = option.featureChoices.find(
      ({ choice }) => choice.kind === 'language',
    ) as FeatureChoiceRequest;
    const view = requestView(request, option, rogue, profile, {});
    expect(view.kind).toBe('language');
    if (view.kind !== 'language') return;
    expect(view.offered).not.toContain(profile.languageTables.standard.knownByAllId);
    for (const id of rogue.proficiencies.languageIds) expect(view.offered).not.toContain(id);
    expect(view.offered).toStrictEqual(
      profile.languages
        .map(({ id }) => id)
        .filter(
          (id) =>
            id !== profile.languageTables.standard.knownByAllId &&
            !rogue.proficiencies.languageIds.includes(id),
        ),
    );
  });
});

describe('the skills of a request that the character is expert in', () => {
  const registry = new MechanicsRegistry(
    new Map([
      [
        'srd-5.2',
        {
          ...srdMechanics,
          advancement: {
            ...srdMechanics.advancement,
            offeredSkillIds: () => ['stealth', 'insight'],
          },
        },
      ],
    ]),
  );
  const offered = (source: 'proficient' | 'class-skills' | 'any') => {
    const rogue = fighterAt(1, 300, {
      proficiencies: { ...fighterAt(1, 300).proficiencies, expertiseSkillIds: ['stealth'] },
    });
    const option = optionFor(rogue, 'rogue');
    const found = option.featureChoices.find(
      ({ choice }) => choice.kind === 'skill',
    ) as FeatureChoiceRequest;
    if (found.choice.kind !== 'skill') throw new Error('not a skill request');
    const request = {
      ...found,
      choice: { ...found.choice, pool: { ...found.choice.pool, source } },
    };
    const view = requestView(request, option, rogue, profile, {}, registry);
    return view.kind === 'skill' ? view.offered : [];
  };

  test('are left out when the pick is among the proficient ones', () => {
    expect(offered('proficient')).toStrictEqual(['insight']);
  });

  test('are offered all the same from any other pool', () => {
    expect(offered('class-skills')).toStrictEqual(['stealth', 'insight']);
    expect(offered('any')).toStrictEqual(['stealth', 'insight']);
  });
});

describe('names', () => {
  test('the definition of a class and the name of a feature, or its id when unknown', () => {
    expect(definitionOf(profile, 'fighter').id).toBe('fighter');
    expect(featureNameOf(profile, 'fighter-ability-score-improvement')).toBe(
      profile.classes
        .flatMap((c) => c.features)
        .find((f) => f.id === 'fighter-ability-score-improvement')?.name,
    );
    expect(featureNameOf(profile, 'no-such-feature')).toBe('no-such-feature');
    const subFeature = profile.classes.flatMap((c) => c.subclasses.flatMap((s) => s.features))[0];
    expect(featureNameOf(profile, subFeature?.id as string)).toBe(subFeature?.name);
  });
});

describe('the rules a request is worked out by', () => {
  const calls: string[] = [];
  const registry = new MechanicsRegistry(
    new Map([
      [
        'srd-5.2',
        {
          ...srdMechanics,
          advancement: {
            ...srdMechanics.advancement,
            offeredSkillIds: () => {
              calls.push('skills');
              return ['stealth', 'insight'];
            },
            optionMet: (_option: unknown, _level: number, _picks: readonly string[]) => {
              calls.push('option');
              return false;
            },
          },
        },
      ],
    ]),
  );

  test('the skills offered are those the policy of the profile says', () => {
    const rogue = fighterAt(1, 300);
    const option = optionFor(rogue, 'rogue');
    const request = option.featureChoices.find(
      ({ choice }) => choice.kind === 'skill',
    ) as FeatureChoiceRequest;
    const view = requestView(request, option, rogue, profile, {}, registry);
    expect(view.kind === 'skill' && view.offered).toStrictEqual(['stealth', 'insight']);
    expect(calls).toStrictEqual(['skills']);
  });

  test('the options offered are those the policy of the profile lets through', () => {
    const wizard = wizardAt(1, 300);
    const option = optionFor(wizard, 'cleric');
    const view = requestView(
      option.featureChoices[0] as FeatureChoiceRequest,
      option,
      wizard,
      profile,
      {},
      registry,
    );
    expect(view.kind === 'options' && view.options).toStrictEqual([]);
    expect(calls).toContain('option');
  });
});

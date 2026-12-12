import { describe, expect, test } from 'vitest';
import { increaseRule } from '../../../../src/application/character/levelUp/increases';
import {
  createLevelUpReducer,
  initialLevelUpState,
  type LevelUpState,
} from '../../../../src/application/character/levelUp/state';
import { levelUpOptions } from '../../../../src/domain/character/levelUp';
import { fighterAt, wizardAt } from '../../../domain/character/levelUpFixtures';
import { sharedProfile } from '../../../fakes/fakeProfiles';

const profile = await sharedProfile();

function reducerFor(character = fighterAt(3, 2700)) {
  const options = levelUpOptions(character, profile);
  const optionOf = (classId: string) =>
    options.classes.find((o) => o.classId === classId) as (typeof options.classes)[number];
  return {
    character,
    reduce: createLevelUpReducer(character, optionOf),
    start: initialLevelUpState(character),
  };
}

describe('the level up reducer', () => {
  test('it starts at the class with nothing picked', () => {
    const { start, character } = reducerFor();
    expect(start).toStrictEqual({
      step: 'class',
      classId: null,
      hitPoints: null,
      subclassId: null,
      picks: {},
      featDetails: {},
      multiclass: { skillIds: [], toolIds: [] },
      weaponMasteries: [],
      spells: character.spells,
    });
  });

  test('going to a step', () => {
    const { reduce, start } = reducerFor();
    expect(reduce(start, { type: 'go', step: 'review' }).step).toBe('review');
  });

  test('choosing a class holds what the character has, and choosing it again changes nothing', () => {
    const { reduce, start, character } = reducerFor(
      fighterAt(3, 2700, { weaponMasteryIds: { fighter: ['longsword', 'dagger', 'mace'] } }),
    );
    const picked = reduce(
      { ...start, step: 'hit-points' },
      { type: 'select-class', classId: 'fighter' },
    );
    expect(picked).toStrictEqual({
      ...start,
      step: 'hit-points',
      classId: 'fighter',
      weaponMasteries: ['longsword', 'dagger', 'mace'],
    });
    expect(reduce(picked, { type: 'select-class', classId: 'fighter' })).toBe(picked);
    const other = reduce(
      { ...picked, hitPoints: { kind: 'fixed' } },
      { type: 'select-class', classId: 'rogue' },
    );
    expect(other).toStrictEqual({
      ...start,
      step: 'hit-points',
      classId: 'rogue',
      spells: character.spells,
    });
  });

  test('hit points and subclass', () => {
    const { reduce, start } = reducerFor();
    expect(
      reduce(start, { type: 'set-hit-points', choice: { kind: 'roll', value: 4 } }).hitPoints,
    ).toStrictEqual({
      kind: 'roll',
      value: 4,
    });
    expect(
      reduce(start, { type: 'select-subclass', subclassId: 'champion', granted: [] }).subclassId,
    ).toBe('champion');
  });

  test('a subclass takes the spells it gives out of the prepared ones', () => {
    const wizard = wizardAt(1, 300);
    const { reduce, start } = reducerFor(wizard);
    const own = wizard.spells.byClass.wizard as NonNullable<(typeof wizard.spells.byClass)[string]>;
    const [first, second] = own.preparedIds as [string, string];
    const chosen = reduce(start, { type: 'select-class', classId: 'wizard' });
    const next = reduce(chosen, {
      type: 'select-subclass',
      subclassId: 'evoker',
      granted: [first, 'unrelated'],
    });
    expect(next.subclassId).toBe('evoker');
    expect(next.spells.byClass.wizard?.preparedIds).toStrictEqual(
      own.preparedIds.filter((id) => id !== first),
    );
    expect(next.spells.byClass.wizard?.preparedIds).toContain(second);
    expect(next.spells.byClass.wizard?.cantripIds).toStrictEqual(own.cantripIds);
    expect(next.spells.byClass.wizard?.spellbookIds).toStrictEqual(own.spellbookIds);
    const other = reduce(start, { type: 'select-subclass', subclassId: 'x', granted: [first] });
    expect(other.spells).toBe(start.spells);
  });

  test('picks are set, and toggled on and off', () => {
    const { reduce, start } = reducerFor();
    const set = reduce(start, { type: 'set-pick', featureId: 'f', choiceId: 'c', ids: ['a'] });
    expect(set.picks).toStrictEqual({ f: { c: ['a'] } });
    const more = reduce(set, { type: 'toggle-pick', featureId: 'f', choiceId: 'c', id: 'b' });
    expect(more.picks).toStrictEqual({ f: { c: ['a', 'b'] } });
    expect(
      reduce(more, { type: 'toggle-pick', featureId: 'f', choiceId: 'c', id: 'a' }).picks,
    ).toStrictEqual({
      f: { c: ['b'] },
    });
    expect(
      reduce(set, { type: 'toggle-pick', featureId: 'f', choiceId: 'd', id: 'x' }).picks,
    ).toStrictEqual({
      f: { c: ['a'], d: ['x'] },
    });
    expect(
      reduce(start, { type: 'toggle-pick', featureId: 'g', choiceId: 'c', id: 'x' }).picks,
    ).toStrictEqual({
      g: { c: ['x'] },
    });
    expect(
      reduce(set, { type: 'set-pick', featureId: 'f', choiceId: 'c2', ids: ['z'] }).picks,
    ).toStrictEqual({ f: { c: ['a'], c2: ['z'] } });
  });

  test('score increases of a feat go up and down', () => {
    const scores = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
    const { reduce, start } = reducerFor();
    const feat = profile.feats.find(
      (f) => f.id === 'ability-score-improvement',
    ) as (typeof profile.feats)[number];
    const rule = increaseRule(feat, profile) as NonNullable<ReturnType<typeof increaseRule>>;
    const up = reduce(start, {
      type: 'bump-increase',
      feat,
      rule,
      abilityId: 'str',
      delta: 1,
      scores,
    });
    expect(up.featDetails).toStrictEqual({
      'ability-score-improvement': { choices: null, abilityIncreases: { str: 1 } },
    });
    const twice = reduce(up, {
      type: 'bump-increase',
      feat,
      rule,
      abilityId: 'dex',
      delta: 1,
      scores,
    });
    expect(twice.featDetails['ability-score-improvement']?.abilityIncreases).toStrictEqual({
      str: 1,
      dex: 1,
    });
    const down = reduce(twice, {
      type: 'bump-increase',
      feat,
      rule,
      abilityId: 'str',
      delta: -1,
      scores,
    });
    expect(down.featDetails['ability-score-improvement']?.abilityIncreases).toStrictEqual({
      dex: 1,
    });
  });

  test('multiclass training and masteries are toggled', () => {
    const { reduce, start } = reducerFor();
    const skill = reduce(start, { type: 'toggle-multiclass', field: 'skillIds', id: 'stealth' });
    expect(skill.multiclass).toStrictEqual({ skillIds: ['stealth'], toolIds: [] });
    expect(
      reduce(skill, { type: 'toggle-multiclass', field: 'skillIds', id: 'stealth' }).multiclass,
    ).toStrictEqual({
      skillIds: [],
      toolIds: [],
    });
    expect(
      reduce(skill, { type: 'toggle-multiclass', field: 'toolIds', id: 'dice' }).multiclass,
    ).toStrictEqual({
      skillIds: ['stealth'],
      toolIds: ['dice'],
    });
    const mastered = reduce(start, { type: 'toggle-mastery', id: 'mace' });
    expect(mastered.weaponMasteries).toStrictEqual(['mace']);
    expect(reduce(mastered, { type: 'toggle-mastery', id: 'mace' }).weaponMasteries).toStrictEqual(
      [],
    );
  });

  test('spells are toggled in their lists, and a spell out of the book is no longer prepared', () => {
    const { reduce, start } = reducerFor(wizardAt(1, 300));
    const own = start.spells.byClass.wizard as NonNullable<
      LevelUpState['spells']['byClass'][string]
    >;
    const added = reduce(start, {
      type: 'toggle-spell',
      classId: 'wizard',
      list: 'spellbookIds',
      id: 'fireball',
    });
    expect(added.spells.byClass.wizard?.spellbookIds).toStrictEqual([
      ...own.spellbookIds,
      'fireball',
    ]);
    expect(added.spells.byClass.wizard?.preparedIds).toStrictEqual(own.preparedIds);
    const dropped = own.preparedIds[0] as string;
    const removed = reduce(start, {
      type: 'toggle-spell',
      classId: 'wizard',
      list: 'spellbookIds',
      id: dropped,
    });
    expect(removed.spells.byClass.wizard?.spellbookIds).toStrictEqual(
      own.spellbookIds.filter((id) => id !== dropped),
    );
    expect(removed.spells.byClass.wizard?.preparedIds).toStrictEqual(
      own.preparedIds.filter((id) => id !== dropped),
    );
    const cantrip = reduce(start, {
      type: 'toggle-spell',
      classId: 'wizard',
      list: 'cantripIds',
      id: 'light',
    });
    expect(cantrip.spells.byClass.wizard?.cantripIds).toStrictEqual(
      own.cantripIds.filter((id) => id !== 'light'),
    );
    expect(cantrip.spells.byClass.wizard?.preparedIds).toStrictEqual(own.preparedIds);
  });

  test('spells of a class that holds none start a list', () => {
    const { reduce, start } = reducerFor();
    const next = reduce(start, {
      type: 'toggle-spell',
      classId: 'cleric',
      list: 'preparedIds',
      id: 'bless',
    });
    expect(next.spells.byClass.cleric).toStrictEqual({
      cantripIds: [],
      preparedIds: ['bless'],
      spellbookIds: [],
    });
  });
});

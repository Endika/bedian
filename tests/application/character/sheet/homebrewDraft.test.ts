import { describe, expect, test } from 'vitest';
import {
  advantageChoices,
  DAMAGE_DICE,
  draftProblems,
  EMPTY_DRAFT,
  effectWords,
  HEALING_DICE,
  type HomebrewDraft,
  homebrewFrom,
  homebrewVerdict,
  isWeaponBase,
  MAX_HOMEBREW_TEXT,
  withEffect,
} from '../../../../src/application/character/sheet/homebrewDraft';
import type { HomebrewEffect } from '../../../../src/domain/character/Homebrew';
import { isPlainDamage } from '../../../../src/domain/dice/plainDamage';
import { srdHomebrew } from '../../../../src/domain/mechanics/srd/srdHomebrew';
import { sharedProfile } from '../../../fakes/fakeProfiles';

const profile = await sharedProfile();
const ATTACK: HomebrewEffect = { kind: 'attack', bonus: 1 };
const DRAGONS: HomebrewEffect = {
  kind: 'damage',
  dice: '1d6',
  damageTypeId: null,
  against: { kind: 'type', creatureTypeId: 'dragon' },
};
const WORDS: HomebrewEffect = { kind: 'words', text: 'Brilla cerca de una trampa.' };

const draft = (over: Partial<HomebrewDraft> = {}) => ({
  ...EMPTY_DRAFT,
  name: ' Cimitarra ',
  baseItemId: 'scimitar',
  effects: [ATTACK, DRAGONS],
  madeBy: ' Ane ',
  ...over,
});

describe('what is missing', () => {
  test('is told all at once', () => {
    expect(draftProblems(EMPTY_DRAFT, profile)).toEqual([
      'Ponle un nombre.',
      'Elige de qué objeto parte.',
      'Añade al menos un efecto.',
      'Di quién lo creó.',
    ]);
    expect(draftProblems(draft({ name: ' ', madeBy: ' ' }), profile)).toEqual([
      'Ponle un nombre.',
      'Di quién lo creó.',
    ]);
    expect(draftProblems(draft(), profile)).toEqual([]);
  });

  test('includes a weapon, for what changes the attack', () => {
    const problem = ['Los efectos sobre el ataque o el daño piden partir de un arma.'];
    const rope = (effects: HomebrewEffect[]) =>
      draftProblems(draft({ baseItemId: 'rope', effects }), profile);
    expect(rope([WORDS, ATTACK])).toEqual(problem);
    expect(rope([DRAGONS])).toEqual(problem);
    expect(rope([WORDS])).toEqual([]);
    expect(draftProblems(draft({ baseItemId: null }), profile)).toEqual([
      'Elige de qué objeto parte.',
    ]);
    expect(isWeaponBase({ baseItemId: 'rope' }, profile)).toBe(false);
    expect(isWeaponBase({ baseItemId: 'scimitar' }, profile)).toBe(true);
  });
});

test('words are kept without blanks around, and not when they say nothing or too much', () => {
  expect(effectWords(' Brilla. ')).toBe('Brilla.');
  expect(effectWords('  ')).toBeNull();
  expect(effectWords('a'.repeat(MAX_HOMEBREW_TEXT))).toHaveLength(MAX_HOMEBREW_TEXT);
  expect(effectWords('a'.repeat(MAX_HOMEBREW_TEXT + 1))).toBeNull();
});

test('the amounts offered can all be rolled', () => {
  expect([...DAMAGE_DICE, ...HEALING_DICE].filter((dice) => !isPlainDamage(dice))).toEqual([]);
});

test('advantage is offered on each skill, ability and saving throw', () => {
  const choices = advantageChoices(profile);
  expect(choices).toHaveLength(profile.skills.length + 2 * profile.abilities.length);
  expect(new Set(choices.map(({ id }) => id)).size).toBe(choices.length);
  expect(choices[0]).toEqual({
    id: choices[0]?.label,
    label: expect.stringContaining('Ventaja en las pruebas de'),
    on: { kind: 'skill', skillId: profile.skills[0]?.id },
  });
  expect(choices.at(-1)?.on.kind).toBe('save');
});

test('an effect goes last, and the same one is not added twice', () => {
  const one = withEffect(draft({ effects: [ATTACK] }), WORDS, profile);
  expect(one.effects).toEqual([ATTACK, WORDS]);
  expect(withEffect(one, { ...ATTACK }, profile)).toBe(one);
});

describe('the verdict', () => {
  const verdict = (over: Partial<HomebrewDraft>, level = 1) =>
    homebrewVerdict(draft(over), profile, srdHomebrew, level);

  test('waits for something to judge', () => {
    expect(verdict({ effects: [] })).toBeNull();
  });

  test('weighs what an item does before it is said from which one it is made', () => {
    const asked: string[] = [];
    const policy: typeof srdHomebrew = {
      ...srdHomebrew,
      measure: (item, ...rest) => {
        asked.push(item.baseItemId);
        return srdHomebrew.measure(item, ...rest);
      },
    };
    const found = homebrewVerdict(draft({ baseItemId: null }), profile, policy, 1);
    expect(found?.kind).toBe('fits');
    expect(asked).toStrictEqual(['']);
  });

  test('names the magic item it is most like when it fits', () => {
    expect(verdict({ effects: [WORDS, DRAGONS, { ...DRAGONS, dice: '3d6' }] }, 5)).toEqual({
      kind: 'fits',
      title: 'Cabe en las reglas',
      text: 'Lo más parecido en las reglas es «Matadragones». Lo escrito con palabras lo valora el máster.',
    });
    expect(verdict({ effects: [DRAGONS] })?.text).toBe(
      'Lo más parecido en las reglas es «Matadragones».',
    );
  });

  test('names the first of two effects that weigh the same', () => {
    const skill: HomebrewEffect = { kind: 'advantage', on: { kind: 'skill', skillId: 'stealth' } };
    expect(verdict({ effects: [DRAGONS, skill] })?.text).toContain('«Matadragones»');
    expect(verdict({ effects: [skill, DRAGONS] })?.text).toContain('«Capa élfica»');
  });

  test('says nothing of a likeness that there is not', () => {
    const save: HomebrewEffect = { kind: 'advantage', on: { kind: 'save', abilityId: 'dex' } };
    expect(verdict({ effects: [save] }, 5)).toMatchObject({ kind: 'fits', text: '' });
  });

  test('leaves words alone to the game master', () => {
    expect(verdict({ effects: [WORDS] })).toEqual({
      kind: 'judge',
      title: 'Lo valora el máster',
      text: 'Un efecto escrito con palabras no se puede medir: decide quien dirija la mesa.',
    });
  });

  test('tells one effect that is too much from several that are', () => {
    const strong = verdict({ effects: [ATTACK, { kind: 'attack', bonus: 3 }] });
    expect(strong).toMatchObject({ kind: 'breaks', title: 'Rompe el juego' });
    expect(strong?.text).toContain('«+3 al ataque y al daño» es demasiado por sí solo');
    expect(strong?.text).toContain('para el nivel 1.');
    const many = verdict({ effects: [ATTACK, DRAGONS, { ...DRAGONS, dice: '1d8' }] });
    expect(many?.text).toContain('Lo que hace, todo junto, es demasiado para el nivel 1.');
    expect(verdict({ effects: [ATTACK, DRAGONS] })?.kind).toBe('fits');
    const atTheLimit: HomebrewEffect = { kind: 'armor-class', bonus: 1 };
    expect(verdict({ effects: [atTheLimit, ATTACK] })?.text).toContain('todo junto');
  });

  test('counts the uses: what is used once weighs less', () => {
    const effects: HomebrewEffect[] = [{ ...DRAGONS, dice: '2d6', against: null }];
    expect(verdict({ effects })?.kind).toBe('breaks');
    expect(verdict({ effects, uses: 'charges', charges: 1, whenSpent: 'gone' })?.kind).toBe('fits');
  });
});

describe('the item made', () => {
  const made = (over: Partial<HomebrewDraft> = {}, level = 1) =>
    homebrewFrom({ ...draft(over), baseItemId: 'scimitar' }, profile, srdHomebrew, level, {
      id: 'h1',
      today: '2026-12-22',
      origin: { kind: 'earlier' },
    });

  test('has what was filled in, tidied, and comes from before', () => {
    expect(made({ cost: ' Pierdes 1d10 ', purpose: ' Para vengar. ' })).toStrictEqual({
      id: 'h1',
      name: 'Cimitarra',
      baseItemId: 'scimitar',
      equipped: false,
      effects: [ATTACK, DRAGONS],
      cost: 'Pierdes 1d10',
      uses: { kind: 'always' },
      origin: { kind: 'earlier' },
      madeBy: 'Ane',
      madeOn: '2026-12-22',
      purpose: 'Para vengar.',
      offRules: false,
    });
  });

  test('keeps its own picture', () => {
    expect(made({ imageAssetId: 'a1' }).imageAssetId).toBe('a1');
  });

  test('starts with all its uses', () => {
    expect(made({ uses: 'daily' }).uses).toEqual({ kind: 'daily', spent: false });
    expect(made({ uses: 'charges', charges: 3, whenSpent: 'recharge' }).uses).toEqual({
      kind: 'charges',
      maximum: 3,
      left: 3,
      whenSpent: 'recharge',
    });
  });

  test('is marked when it breaks the rules for the level', () => {
    const effects: HomebrewEffect[] = [{ kind: 'attack', bonus: 2 }];
    expect(made({ effects }).offRules).toBe(true);
    expect(made({ effects }, 5).offRules).toBe(false);
  });
});

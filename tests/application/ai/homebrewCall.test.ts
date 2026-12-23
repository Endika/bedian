import { describe, expect, test } from 'vitest';
import { homebrewOfCall } from '../../../src/application/ai/homebrewCall';
import type { ArgValue } from '../../../src/application/ai/toolSpec';
import { srdHomebrew } from '../../../src/domain/mechanics/srd/srdHomebrew';
import { full as srdProfile } from './contextFixtures';

const MADE = {
  id: 'h1',
  today: '2026-12-22',
  origin: { kind: 'campaign', campaignId: 'c1', campaignName: 'La mina' },
} as const;

const asked = (args: Record<string, ArgValue>, level = 20) =>
  homebrewOfCall(
    { name: 'Colmillo', baseItemId: 'scimitar', purpose: 'La forjó Brom.', ...args },
    srdProfile,
    srdHomebrew,
    level,
    MADE,
  );
const itemOf = (args: Record<string, ArgValue>, level?: number) => {
  const read = asked(args, level);
  if (!read.ok) throw new Error(read.detail);
  return read.item;
};

test('makes the item, signed by the game master, for ever unless the call says otherwise', () => {
  expect(itemOf({ attackBonus: 1 })).toStrictEqual({
    id: 'h1',
    name: 'Colmillo',
    baseItemId: 'scimitar',
    equipped: false,
    effects: [{ kind: 'attack', bonus: 1 }],
    cost: '',
    uses: { kind: 'always' },
    origin: MADE.origin,
    madeBy: 'El máster',
    madeOn: '2026-12-22',
    purpose: 'La forjó Brom.',
    offRules: false,
  });
});

test.each([
  [{ armorBonus: 1 }, { kind: 'armor-class', bonus: 1 }],
  [{ damageDice: '1d6' }, { kind: 'damage', dice: '1d6', damageTypeId: null, against: null }],
  [
    { damageDice: '1d6', damageType: 'fire', damageAgainst: 'dragon' },
    {
      kind: 'damage',
      dice: '1d6',
      damageTypeId: 'fire',
      against: { kind: 'type', creatureTypeId: 'dragon' },
    },
  ],
  [{ resistance: 'fire' }, { kind: 'resistance', damageTypeId: 'fire' }],
  [{ advantageSkill: 'stealth' }, { kind: 'advantage', on: { kind: 'skill', skillId: 'stealth' } }],
  [{ advantageSave: 'dex' }, { kind: 'advantage', on: { kind: 'save', abilityId: 'dex' } }],
  [{ words: 'Brilla cerca del oro' }, { kind: 'words', text: 'Brilla cerca del oro' }],
])('%j is one effect', (args, effect) => {
  expect(itemOf(args).effects).toStrictEqual([effect]);
});

describe('a spell', () => {
  const ball = { madeFrom: 'spell', baseItemId: 'fireball' };

  test('is made from one of the rules', () => {
    expect(itemOf({ ...ball, damageDice: '1d6' })).toMatchObject({
      baseItemId: 'fireball',
      baseKind: 'spell',
      effects: [{ kind: 'damage', dice: '1d6' }],
    });
    expect(itemOf({ madeFrom: 'item', attackBonus: 1 })).not.toHaveProperty('baseKind');
  });

  test('is refused when its base is no spell, when it has uses, and when it is too much', () => {
    expect(asked({ madeFrom: 'spell', words: 'Hiela' })).toMatchObject({
      code: 'unknown_id',
      detail: expect.stringContaining('such as "fireball"'),
    });
    expect(asked({ baseItemId: 'fireball', words: 'Hiela' })).toMatchObject({
      code: 'unknown_id',
      detail: expect.stringContaining('such as "scimitar"'),
    });
    expect(asked({ ...ball, words: 'Hiela', uses: 'daily' })).toMatchObject({
      ok: false,
      code: 'incomplete_item',
      detail: expect.stringContaining('leave out "uses"'),
    });
    expect(asked({ ...ball, damageDice: '1d6' }, 5)).toMatchObject({
      code: 'breaks_the_rules',
      detail: expect.stringContaining('a spell of a lower level'),
    });
  });
});

test('reads what it asks in return and how often it works', () => {
  const potion = itemOf({
    baseItemId: 'rope',
    healingDice: '1d8',
    inReturn: 'Tiemblas',
    uses: 'charges',
    charges: 3,
    whenSpent: 'gone',
  });
  expect(potion).toMatchObject({
    effects: [{ kind: 'healing', dice: '1d8' }],
    cost: 'Tiemblas',
    uses: { kind: 'charges', maximum: 3, left: 3, whenSpent: 'gone' },
  });
  expect(itemOf({ attackBonus: 1, uses: 'daily' }).uses).toStrictEqual({
    kind: 'daily',
    spent: false,
  });
  expect(itemOf({ attackBonus: 1, uses: 'charges' }).uses).toStrictEqual({
    kind: 'charges',
    maximum: 1,
    left: 1,
    whenSpent: 'plain',
  });
});

describe('refuses', () => {
  test.each([
    ['baseItemId', { baseItemId: 'lightsaber' }],
    ['damageType', { damageDice: '1d6', damageType: 'love' }],
    ['damageAgainst', { damageDice: '1d6', damageAgainst: 'tax-collector' }],
    ['resistance', { resistance: 'love' }],
    ['advantageSkill', { advantageSkill: 'knitting' }],
  ])('a %s the rules do not have, by its name', (name, args) => {
    expect(asked({ attackBonus: 1, ...args })).toStrictEqual({
      ok: false,
      code: 'unknown_id',
      detail: `"${name}" is no id of the rules: send the lowercase English name with hyphens, such as "scimitar"`,
    });
  });

  test('an item that does nothing, and an attack on what is no weapon, saying all that is wrong', () => {
    expect(asked({})).toStrictEqual({
      ok: false,
      code: 'incomplete_item',
      detail: 'Añade al menos un efecto.',
    });
    expect(asked({ baseItemId: 'rope', attackBonus: 1, name: ' ' })).toStrictEqual({
      ok: false,
      code: 'incomplete_item',
      detail: 'Ponle un nombre. Los efectos sobre el ataque o el daño piden partir de un arma.',
    });
  });

  test('what is too much for the level of the character', () => {
    expect(asked({ attackBonus: 3 }, 2)).toStrictEqual({
      ok: false,
      code: 'breaks_the_rules',
      detail: 'it is too much for a character of level 2: make it weaker, or give it fewer uses',
    });
    expect(asked({ attackBonus: 3 }, 17).ok).toBe(true);
  });
});

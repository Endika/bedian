import { describe, expect, test } from 'vitest';
import { parseActBody } from '../../../src/server/combat/actBody';

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
const KEY = 'e0000000-0000-4000-8000-000000000001';
const TOKEN = 'a0000000-0000-4000-8000-000000000001';
const TARGET = 'A0000000-0000-4000-8000-000000000002';

const body = (act: unknown, over: object = {}) => ({
  campaignId: CAMPAIGN,
  requestKey: KEY,
  tokenId: TOKEN,
  act,
  ...over,
});
const attack = (source: unknown, extra: object = {}) => ({
  kind: 'attack',
  targetId: TARGET,
  source,
  ...extra,
});
const CUSTOM = { bonus: 5, damage: '2d6+3', damageTypeId: 'fire', range: 'ranged' };

describe('the body of an act request', () => {
  test('reads an attack with a weapon, an entry or a custom one, in the action unless told', () => {
    expect(parseActBody(body(attack({ weaponId: 'longsword' })))).toStrictEqual({
      campaignId: CAMPAIGN,
      requestKey: KEY,
      tokenId: TOKEN,
      act: {
        kind: 'attack',
        targetId: TARGET.toLowerCase(),
        source: { weaponId: 'longsword' },
        economy: 'action',
      },
    });
    expect(parseActBody(body(attack({ entry: 'Mordisco' })))?.act).toMatchObject({
      source: { entry: 'Mordisco' },
    });
    expect(parseActBody(body(attack({ custom: CUSTOM })))?.act).toMatchObject({
      source: { custom: CUSTOM },
    });
  });

  test.each(['action', 'bonus', 'reaction'])('reads the economy %s', (economy) => {
    expect(parseActBody(body(attack({ entry: 'x' }, { economy })))?.act).toMatchObject({ economy });
  });

  test('lowercases the ids', () => {
    const read = parseActBody(
      body(attack({ entry: 'x' }), {
        campaignId: CAMPAIGN.toUpperCase(),
        tokenId: TOKEN.toUpperCase(),
      }),
    );
    expect(read).toMatchObject({ campaignId: CAMPAIGN, tokenId: TOKEN });
  });

  test.each([
    ['not an object', 'x'],
    ['nothing', null],
    ['an action under another kind', body({ kind: 'swing', action: 'dash' })],
    ['no act', body(undefined)],
    ['an act that is not an object', body('attack')],
    ['an unknown kind', body({ kind: 'swing', targetId: TARGET, source: { entry: 'x' } })],
    ['a bad campaign', body(attack({ entry: 'x' }), { campaignId: 'nope' })],
    ['a bad key', body(attack({ entry: 'x' }), { requestKey: 'nope' })],
    ['a bad token', body(attack({ entry: 'x' }), { tokenId: 'nope' })],
    ['a bad target', body(attack({ entry: 'x' }, { targetId: 'nope' }))],
    ['no source', body(attack(undefined))],
    ['a source with two ways', body(attack({ entry: 'x', weaponId: 'y' }))],
    ['an empty source', body(attack({}))],
    ['an empty entry', body(attack({ entry: '' }))],
    ['an entry that is not text', body(attack({ entry: 3 }))],
    ['an entry that is too long', body(attack({ entry: 'x'.repeat(81) }))],
    ['a weapon that is not a slug', body(attack({ weaponId: 'Long Sword' }))],
    ['a weapon that is too long', body(attack({ weaponId: 'a'.repeat(61) }))],
    ['a custom that is not an object', body(attack({ custom: 'x' }))],
    ['an unknown economy', body(attack({ entry: 'x' }, { economy: 'free' }))],
    ['a bonus that is not whole', body(attack({ custom: { ...CUSTOM, bonus: 1.5 } }))],
    ['a bonus that is huge', body(attack({ custom: { ...CUSTOM, bonus: 101 } }))],
    ['damage that is not dice', body(attack({ custom: { ...CUSTOM, damage: 'lots' } }))],
    ['damage that compares', body(attack({ custom: { ...CUSTOM, damage: '2d6>=3' } }))],
    ['damage that keeps', body(attack({ custom: { ...CUSTOM, damage: '2d6kh1' } }))],
    ['damage with hit faces', body(attack({ custom: { ...CUSTOM, damage: '1d6[6-5]' } }))],
    ['an entry that is a list', body(attack({ entry: ['Garras'] }))],
    ['a source of something else', body(attack({ other: { entry: 'x' } }))],
    [
      'damage with a term that keeps among plain ones',
      body(attack({ custom: { ...CUSTOM, damage: '1d6+4d6kh1' } })),
    ],
    [
      'damage one character too long',
      body(attack({ custom: { ...CUSTOM, damage: '10d1000+10d1000+10d1000+10d1000+10d1000+1' } })),
    ],
    ['damage that is a number in text form', body(attack({ custom: { ...CUSTOM, damage: 5 } }))],
    ['damage that is empty', body(attack({ custom: { ...CUSTOM, damage: '' } }))],
    [
      'damage that is too long',
      body(attack({ custom: { ...CUSTOM, damage: `1d6${'+1'.repeat(30)}` } })),
    ],
    [
      'a damage type that is not a slug',
      body(attack({ custom: { ...CUSTOM, damageTypeId: 'Fire!' } })),
    ],
    ['a range that is neither', body(attack({ custom: { ...CUSTOM, range: 'both' } }))],
  ])('refuses %s', (_name, input) => {
    expect(parseActBody(input)).toBeNull();
  });

  test('accepts the longest entry, weapon, damage and bonus that fit', () => {
    expect(parseActBody(body(attack({ entry: 'x'.repeat(80) })))).not.toBeNull();
    expect(parseActBody(body(attack({ entry: 'ñ'.repeat(80) })))).not.toBeNull();
    expect(parseActBody(body(attack({ weaponId: 'a'.repeat(60) })))).not.toBeNull();
    const damage = '10d1000+10d1000+10d1000+10d1000+10d100+1';
    expect(damage).toHaveLength(40);
    expect(parseActBody(body(attack({ custom: { ...CUSTOM, damage } })))).not.toBeNull();
    expect(parseActBody(body(attack({ custom: { ...CUSTOM, bonus: 100 } })))).not.toBeNull();
    expect(parseActBody(body(attack({ custom: { ...CUSTOM, bonus: -100 } })))).not.toBeNull();
  });

  test('accepts damage that is a number or plain dice with modifiers', () => {
    for (const damage of ['1', '12', '1d8', '1d8+2', '2d6-1', '1d6+1d4+2']) {
      expect(parseActBody(body(attack({ custom: { ...CUSTOM, damage } })))).not.toBeNull();
    }
  });
});

const T1 = 'a0000000-0000-4000-8000-000000000003';
const T2 = 'a0000000-0000-4000-8000-000000000004';
const save = (over: object = {}) => ({
  kind: 'save',
  targetIds: [T1, T2],
  source: { entry: 'Llamarada' },
  ...over,
});
const CUSTOM_SAVE = {
  abilityId: 'dex',
  dc: 13,
  damage: '8d6',
  damageTypeId: 'fire',
  halfOnSuccess: true,
  conditionId: 'prone',
};

describe('the body of a save request', () => {
  test('reads an entry or a custom save, for the action unless told', () => {
    expect(parseActBody(body(save()))?.act).toStrictEqual({
      kind: 'save',
      targetIds: [T1, T2],
      source: { entry: 'Llamarada' },
      economy: 'action',
    });
    expect(
      parseActBody(body(save({ source: { custom: CUSTOM_SAVE }, economy: 'bonus' })))?.act,
    ).toMatchObject({
      source: { custom: CUSTOM_SAVE },
      economy: 'bonus',
    });
  });

  test('has a custom save that asks for no damage, no half and no condition', () => {
    const bare = { abilityId: 'wis', dc: 0 };
    expect(parseActBody(body(save({ source: { custom: bare } })))?.act).toMatchObject({
      source: {
        custom: { damage: null, damageTypeId: null, halfOnSuccess: false, conditionId: null },
      },
    });
    expect(
      parseActBody(body(save({ source: { custom: { ...bare, conditionId: 'frightened' } } }))),
    ).not.toBeNull();
  });

  test('lowercases the targets', () => {
    expect(parseActBody(body(save({ targetIds: [T1.toUpperCase()] })))?.act).toMatchObject({
      targetIds: [T1],
    });
  });

  const custom = (over: object) => save({ source: { custom: { ...CUSTOM_SAVE, ...over } } });
  test.each([
    ['no targets', save({ targetIds: [] })],
    ['targets that are not a list', save({ targetIds: T1 })],
    ['a target that is not an id', save({ targetIds: [T1, 'x'] })],
    ['a target twice', save({ targetIds: [T1, T1.toUpperCase()] })],
    [
      'too many targets',
      save({
        targetIds: Array.from(
          { length: 21 },
          (_v, n) => `a0000000-0000-4000-8000-0000000001${String(n).padStart(2, '0')}`,
        ),
      }),
    ],
    ['no source', save({ source: undefined })],
    ['a source with two ways', save({ source: { entry: 'x', custom: CUSTOM_SAVE } })],
    ['an empty entry', save({ source: { entry: '' } })],
    ['a custom that is not an object', save({ source: { custom: 'x' } })],
    ['an unknown economy', save({ economy: 'free' })],
    ['an unknown ability', custom({ abilityId: 'luck' })],
    ['an ability that is not text', custom({ abilityId: 3 })],
    ['a difficulty that is not whole', custom({ dc: 12.5 })],
    ['a negative difficulty', custom({ dc: -1 })],
    ['a huge difficulty', custom({ dc: 101 })],
    ['a half that is not a flag', custom({ halfOnSuccess: 'yes' })],
    ['damage that is not dice', custom({ damage: 'lots' })],
    ['damage with no type', custom({ damageTypeId: null })],
    ['a type with no damage', custom({ damage: null })],
    ['a type that is not a slug', custom({ damageTypeId: 'Fire!' })],
    ['a condition that is not a slug', custom({ conditionId: 'Down!' })],
  ])('refuses %s', (_name, input) => {
    expect(parseActBody(body(input))).toBeNull();
  });
});

describe('the body of an action request', () => {
  test.each(['dash', 'disengage', 'dodge', 'stand'])(
    'reads %s, for the action unless told',
    (action) => {
      expect(parseActBody(body({ kind: 'action', action }))?.act).toStrictEqual({
        kind: 'action',
        action,
        economy: 'action',
      });
    },
  );

  test('reads the bonus action', () => {
    expect(
      parseActBody(body({ kind: 'action', action: 'dash', economy: 'bonus' }))?.act,
    ).toMatchObject({
      economy: 'bonus',
    });
  });

  test.each([
    ['an unknown action', { kind: 'action', action: 'fly' }],
    ['no action', { kind: 'action' }],
    ['a reaction', { kind: 'action', action: 'dash', economy: 'reaction' }],
    ['an unknown kind', { kind: 'constructor' }],
  ])('refuses %s', (_name, act) => {
    expect(parseActBody(body(act))).toBeNull();
  });
});

describe('the limits of a save and an action request', () => {
  const asked = (over: object) => save({ source: { custom: { ...CUSTOM_SAVE, ...over } } });

  test('are met to the last target and the last point of difficulty', () => {
    const targetIds = Array.from(
      { length: 20 },
      (_v, n) => `a0000000-0000-4000-8000-0000000001${String(n).padStart(2, '0')}`,
    );
    expect(parseActBody(body(save({ targetIds })))).not.toBeNull();
    expect(parseActBody(body(save({ targetIds: [...targetIds, T1] })))).toBeNull();
    expect(parseActBody(body(asked({ dc: 100 })))).not.toBeNull();
    expect(parseActBody(body(asked({ dc: 101 })))).toBeNull();
    expect(parseActBody(body(asked({ dc: 0 })))).not.toBeNull();
  });

  test.each([
    ['an ability that is a list', asked({ abilityId: ['dex'] })],
    ['an ability that is nothing', asked({ abilityId: null })],
    ['a source that is none of the two', save({ source: { spell: {} } })],
    ['a custom that is nothing', save({ source: { custom: null } })],
    ['a custom that is a list', save({ source: { custom: [CUSTOM_SAVE] } })],
    ['an action under another kind', { kind: 'swing', action: 'dash' }],
  ])('refuse %s', (_name, act) => {
    expect(parseActBody(body(act))).toBeNull();
  });
});

describe('the area of a save request', () => {
  const area = (over: object = {}) => ({ shape: 'sphere', x: 10, y: 3, feet: 20, ...over });
  const parsed = (value: unknown) => {
    const read = parseActBody(body(save({ area: value })));
    return read === null ? null : (read.act as { area?: unknown }).area;
  };

  test('is read as it is for a sphere or a cube, and a save with none has none', () => {
    expect(parsed(area())).toStrictEqual({ shape: 'sphere', x: 10, y: 3, feet: 20 });
    expect(parsed(area({ shape: 'cube' }))).toStrictEqual({ shape: 'cube', x: 10, y: 3, feet: 20 });
    expect(parseActBody(body(save()))?.act).not.toHaveProperty('area');
  });

  test('is read with the cell a cone or a line runs towards', () => {
    expect(parsed(area({ shape: 'cone', aim: { x: 12, y: 3 } }))).toStrictEqual({
      shape: 'cone',
      x: 10,
      y: 3,
      feet: 20,
      aim: { x: 12, y: 3 },
    });
    expect(parsed(area({ shape: 'line', aim: { x: 10, y: 0 } }))).toMatchObject({ shape: 'line' });
  });

  test('is refused when a cone or a line has no cell to run towards, or one that is its own, or one that is not a cell', () => {
    for (const shape of ['cone', 'line']) {
      expect(parsed(area({ shape }))).toBeNull();
      expect(parsed(area({ shape, aim: { x: 10, y: 3 } }))).toBeNull();
      expect(parsed(area({ shape, aim: { x: 10, y: 60 } }))).toBeNull();
      expect(parsed(area({ shape, aim: { x: -1, y: 4 } }))).toBeNull();
      expect(parsed(area({ shape, aim: { x: 1.5, y: 4 } }))).toBeNull();
      expect(parsed(area({ shape, aim: { x: 1 } }))).toBeNull();
      expect(parsed(area({ shape, aim: { y: 1 } }))).toBeNull();
      expect(parsed(area({ shape, aim: 'east' }))).toBeNull();
      expect(parsed(area({ shape, aim: { x: 10, y: 4 } }))).not.toBeNull();
      expect(parsed(area({ shape, aim: { x: 11, y: 3 } }))).not.toBeNull();
    }
  });

  test('is refused when a sphere or a cube is given a cell to run towards', () => {
    expect(parsed(area({ aim: { x: 1, y: 1 } }))).toBeNull();
    expect(parsed(area({ shape: 'cube', aim: { x: 1, y: 1 } }))).toBeNull();
  });

  test('is refused when it is not of a shape, a cell and a reach that are possible', () => {
    expect(parsed(area({ shape: 'torus' }))).toBeNull();
    expect(parsed(area({ shape: undefined }))).toBeNull();
    expect(parsed(area({ x: -1 }))).toBeNull();
    expect(parsed(area({ x: 60 }))).toBeNull();
    expect(parsed(area({ x: 59 }))).not.toBeNull();
    expect(parsed(area({ x: 0, y: 0 }))).not.toBeNull();
    expect(parsed(area({ y: -1 }))).toBeNull();
    expect(parsed(area({ y: 60 }))).toBeNull();
    expect(parsed(area({ y: 59 }))).not.toBeNull();
    expect(parsed(area({ x: 1.5 }))).toBeNull();
    expect(parsed(area({ y: '3' }))).toBeNull();
    expect(parsed(area({ feet: 0 }))).toBeNull();
    expect(parsed(area({ feet: 1 }))).not.toBeNull();
    expect(parsed(area({ feet: 60 }))).not.toBeNull();
    expect(parsed(area({ feet: 61 }))).toBeNull();
    expect(parsed(area({ feet: 2.5 }))).toBeNull();
    expect(parsed(area({ feet: '20' }))).toBeNull();
    expect(parsed('sphere')).toBeNull();
    expect(parsed(null)).toBeNull();
    expect(parsed([])).toBeNull();
  });
});

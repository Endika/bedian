import { describe, expect, test } from 'vitest';
import { MAX_AREA_FEET } from '../../../src/domain/board/areaCells';
import { MAX_SIDE } from '../../../src/domain/board/GridMap';
import { isSlug, parseActBody } from '../../../src/server/combat/actBody';
import { slipsThrough } from '../slipsThrough';

const sent = (n: number) => `A0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const id = (n: number) => sent(n).toLowerCase();
const many = (count: number) => Array.from({ length: count }, (_, n) => id(n));
const ids = { campaignId: sent(1), requestKey: sent(2), tokenId: sent(3) };
const act = (what: unknown) => parseActBody({ ...ids, act: what })?.act ?? null;

const attack = { kind: 'attack', targetId: id(4), source: { entry: 'Mordisco' } };
const magic = { bonus: 5, damage: '2d6+3', damageTypeId: 'fire', range: 'ranged' };
const save = { kind: 'save', targetIds: [id(4)], source: { entry: 'Aliento' } };
const effect = {
  abilityId: 'dex',
  dc: 13,
  damage: '8d6',
  damageTypeId: 'fire',
  halfOnSuccess: true,
  conditionId: 'prone',
};

test('a slug is short, in lower case and with single hyphens', () => {
  expect(['fire', 'long-sword-2', 'a'.repeat(60)].every(isSlug)).toBe(true);
  expect(['', 'Fire', 'a--b', '-a', 'a-', 'a'.repeat(61), ['a']].some(isSlug)).toBe(false);
});

describe('an attack', () => {
  test('is of the sheet, with a weapon or made up, for any part of the turn', () => {
    for (const source of [{ entry: '🐺'.repeat(80) }, { weaponId: 'dagger' }, { custom: magic }]) {
      expect(act({ ...attack, source })).toStrictEqual({ ...attack, source, economy: 'action' });
    }
    for (const economy of ['action', 'bonus', 'reaction']) {
      expect(act({ ...attack, economy })).toStrictEqual({ ...attack, economy });
    }
    expect(
      slipsThrough(act, attack, {
        targetId: ['x', undefined],
        economy: ['free', null],
        source: [
          {},
          null,
          [],
          { spell: 'x' },
          { toString: 'x' },
          { entry: '' },
          { entry: 'a'.repeat(81) },
          { entry: ['x'] },
          { weaponId: 'Dagger' },
          { entry: 'x', weaponId: 'dagger' },
        ],
      }),
    ).toStrictEqual([]);
  });

  test('made up has numbers and damage the rules can roll', () => {
    const custom = (made: unknown) => act({ ...attack, source: { custom: made } });
    for (const over of [{ bonus: -100 }, { bonus: 100 }, { range: 'melee' }]) {
      const source = { custom: { ...magic, ...over } };
      expect(custom({ ...source.custom, extra: 1 })).toMatchObject({ source });
    }
    expect(
      slipsThrough(custom, magic, {
        bonus: [-101, 101, undefined],
        damage: ['2d6kh1+3', '2d6>=4', 'x', null],
        damageTypeId: ['Fire', null],
        range: ['far'],
      }),
    ).toStrictEqual([]);
    expect(custom(null)).toBeNull();
  });
});

describe('a saving throw', () => {
  test('is asked of several creatures, each once', () => {
    expect(act(save)).toStrictEqual({ ...save, economy: 'action' });
    expect(act({ ...save, economy: 'bonus' })).toStrictEqual({ ...save, economy: 'bonus' });
    expect(act({ ...save, targetIds: many(20) })).not.toBeNull();
    expect(
      slipsThrough(act, save, {
        targetIds: [[], many(21), [sent(4), id(4)], ['x']],
        source: [{ weaponId: 'dagger' }, { custom: magic }, { entry: '' }],
        economy: ['free'],
        area: [null],
      }),
    ).toStrictEqual([]);
  });

  test('made up does damage, leaves a condition, or both', () => {
    const custom = (made: unknown) => act({ ...save, source: { custom: made } });
    const none = { damage: null, damageTypeId: null, halfOnSuccess: false, conditionId: null };
    expect(custom(effect)).toMatchObject({ source: { custom: effect } });
    expect(custom({ abilityId: 'str', dc: 0 })).toStrictEqual({
      ...save,
      source: { custom: { abilityId: 'str', dc: 0, ...none } },
      economy: 'action',
    });
    for (const abilityId of ['str', 'dex', 'con', 'int', 'wis', 'cha']) {
      expect(custom({ ...effect, abilityId, dc: 100 })).not.toBeNull();
    }
    expect(
      slipsThrough(custom, effect, {
        abilityId: ['luck'],
        dc: [-1, 101],
        damage: [null, 'x'],
        damageTypeId: [null, 'Fire'],
        halfOnSuccess: ['yes'],
        conditionId: ['Prone'],
      }),
    ).toStrictEqual([]);
  });

  test('may draw an area, which runs towards another cell only when it is a cone or a line', () => {
    const last = MAX_SIDE - 1;
    const place = { x: last, y: 0, feet: MAX_AREA_FEET };
    const drawn = (area: unknown) => act({ ...save, area });
    for (const area of [
      { shape: 'sphere', ...place },
      { shape: 'cube', ...place, x: 0, y: last, feet: 1 },
      { shape: 'cone', ...place, aim: { x: 0, y: 0 } },
      { shape: 'line', ...place, aim: { x: last, y: last } },
    ]) {
      expect(drawn({ ...area, color: 'red' })).toStrictEqual({ ...save, area, economy: 'action' });
    }
    const cone = { shape: 'cone', ...place, aim: { x: 0, y: 0 } };
    expect(
      slipsThrough(drawn, cone, {
        shape: ['sphere', 'cube', 'star'],
        x: [-1, MAX_SIDE],
        y: [-1, MAX_SIDE],
        feet: [0, MAX_AREA_FEET + 1],
        aim: [undefined, { x: last, y: 0 }, { x: MAX_SIDE, y: 0 }, { x: 0, y: -1 }],
      }),
    ).toStrictEqual([]);
  });
});

test('a spell is aimed at creatures, the same one twice too, at a cell or at nothing', () => {
  const cast = { kind: 'cast', spellId: 'fireball', targetIds: [id(4)] };
  const { targetIds: _, ...unaimed } = cast;
  const point = { x: 0, y: MAX_SIDE - 1 };
  const read = { ...cast, sparesFriends: false };
  expect(act(cast)).toStrictEqual(read);
  expect(act({ ...cast, sparesFriends: true })).toStrictEqual({ ...cast, sparesFriends: true });
  expect(act({ ...cast, slotLevel: 9, targetIds: [id(4), id(4)] })).toStrictEqual({
    ...read,
    slotLevel: 9,
    targetIds: [id(4), id(4)],
  });
  const more = { metamagic: 'subtle-spell', damageTypeId: 'cold' };
  expect(act({ ...cast, ...more })).toStrictEqual({ ...read, ...more });
  expect(act({ ...unaimed, point })).toStrictEqual({
    ...unaimed,
    targetIds: [],
    point,
    sparesFriends: false,
  });
  expect(act({ ...cast, targetIds: many(20) })).not.toBeNull();
  expect(act(unaimed)).toStrictEqual({ ...unaimed, targetIds: [], sparesFriends: false });
  expect(
    slipsThrough(act, cast, {
      spellId: ['Fireball', undefined],
      slotLevel: [0, 10, 1.5, null],
      metamagic: ['Subtle Spell', null],
      damageTypeId: ['Cold', null],
      targetIds: [[], many(21), ['x']],
      point: [point],
      sparesFriends: ['yes', null],
    }),
  ).toStrictEqual([]);
  expect(
    slipsThrough(
      act,
      { ...unaimed, point },
      { point: [{ x: 0 }, { x: -1, y: 0 }, { x: 0, y: MAX_SIDE }] },
    ),
  ).toStrictEqual([]);
});

test('an action is one of the list, never as a reaction', () => {
  for (const action of ['dash', 'disengage', 'dodge', 'stand', 'other']) {
    const read = { kind: 'action', action, economy: 'action' };
    expect(act({ kind: 'action', action })).toStrictEqual(read);
    expect(act(read)).toStrictEqual(read);
  }
  const dash = { kind: 'action', action: 'dash', economy: 'bonus' };
  expect(act(dash)).toStrictEqual(dash);
  expect(slipsThrough(act, dash, { action: ['hide'], economy: ['reaction'] })).toStrictEqual([]);
  const hands = { ...dash, action: 'lay-on-hands', targetId: id(4), amount: 5 };
  expect(act(hands)).toStrictEqual(hands);
  expect(slipsThrough(act, hands, { targetId: ['bran'], amount: [0, 101, 2.5] })).toStrictEqual([]);
});

import { describe, expect, test } from 'vitest';
import { parseActBody } from '../../../src/server/combat/actBody';

const ID = (n: number) => `a0000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;
const attack = (source: unknown) => ({
  campaignId: ID(1),
  requestKey: ID(2),
  tokenId: ID(3),
  act: { kind: 'attack', targetId: ID(4), source },
});
/** Six lots of dice and a seventh: 40 characters, as many as a damage may have. */
const LONG_DAMAGE = `${Array.from({ length: 6 }, () => '10d10').join('+')}+1d10`;
const custom = (over: object = {}) => ({
  custom: { bonus: 5, damage: '2d6+3', damageTypeId: 'fire', range: 'ranged', ...over },
});

describe('what the body of an attack may not be', () => {
  test.each([
    ['an entry that is a list', attack({ entry: ['x'] })],
    ['an entry that is nothing', attack({ entry: null })],
    ['a weapon that is a list', attack({ weaponId: ['longsword'] })],
    ['a weapon that is nothing', attack({ weaponId: null })],
    ['a source that is none of the three', attack({ spell: {} })],
    ['a custom that is nothing', attack({ custom: null })],
    ['a custom that is a list', attack({ custom: [custom().custom] })],
    ['damage that keeps and adds', attack(custom({ damage: '2d6kh1+3' }))],
    ['damage that is a comparison and adds', attack(custom({ damage: '2d6+3>=4' }))],
    ['damage of 41 characters', attack(custom({ damage: `${LONG_DAMAGE}0` }))],
    ['damage that is nothing', attack(custom({ damage: null }))],
    ['a damage type that is nothing', attack(custom({ damageTypeId: null }))],
    ['a damage type that is a list', attack(custom({ damageTypeId: ['fire'] }))],
    ['a bonus of 101', attack(custom({ bonus: 101 }))],
    ['a bonus of -101', attack(custom({ bonus: -101 }))],
    ['nothing at all', null],
    ['a list', [attack({ entry: 'x' })]],
  ])('is %s', (_name, input) => {
    expect(parseActBody(input)).toBeNull();
  });

  test('is not long enough to be cut, nor big enough to be refused, at the very limit', () => {
    for (const source of [
      { entry: 'x'.repeat(80) },
      { weaponId: 'a'.repeat(60) },
      custom({ damage: LONG_DAMAGE }),
      custom({ bonus: 100 }),
      custom({ bonus: -100 }),
    ]) {
      expect(parseActBody(attack(source))).not.toBeNull();
    }
  });
});

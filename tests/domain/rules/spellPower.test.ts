import { describe, expect, test } from 'vitest';
import type { SpellLevel } from '../../../src/domain/rules/RuleProfile';
import { spellPower } from '../../../src/domain/rules/spellPower';

const at = (characterLevel: number, slotLevel = 0) => ({ characterLevel, slotLevel });
const spell = (level: SpellLevel) => ({ level });

describe('the power of a spell', () => {
  test.each([
    [1, '1d8'],
    [4, '1d8'],
    [5, '2d8'],
    [10, '2d8'],
    [11, '3d8'],
    [16, '3d8'],
    [17, '4d8'],
    [20, '4d8'],
  ])('a cantrip cast at level %i rolls %s', (level, dice) => {
    const effect = { dice: { count: 1, die: 8, more: 1 } };
    expect(spellPower(spell(0), effect, at(level))).toStrictEqual({ dice, targets: 1 });
  });

  test('a cantrip may grow in rays and not in dice', () => {
    const effect = { dice: { count: 1, die: 10 }, targets: { count: 1, more: 1 } };
    expect(spellPower(spell(0), effect, at(11))).toStrictEqual({ dice: '1d10', targets: 3 });
  });

  test('another spell grows with its slot, whatever the level of its caster', () => {
    const fireball = { dice: { count: 8, die: 6, more: 1 } };
    expect(spellPower(spell(3), fireball, at(17, 3))).toStrictEqual({ dice: '8d6', targets: 1 });
    expect(spellPower(spell(3), fireball, at(17, 5))).toStrictEqual({ dice: '10d6', targets: 1 });
    const darts = { dice: { count: 1, die: 4, plus: 1 }, targets: { count: 3, more: 1 } };
    expect(spellPower(spell(1), darts, at(5, 3))).toStrictEqual({ dice: '1d4+1', targets: 5 });
  });

  test('what rolls nothing says how much', () => {
    const heal = { dice: { count: 70, die: 1, more: 10 }, fixed: true };
    expect(spellPower(spell(6), heal, at(11, 8))).toStrictEqual({ dice: '90', targets: 1 });
  });

  test('what it does later grows on its own', () => {
    const arrow = {
      dice: { count: 4, die: 4, more: 1 },
      later: { dice: { count: 2, die: 4, more: 1 }, when: 'end' },
    } as const;
    expect(spellPower(spell(2), arrow, at(5, 4))).toStrictEqual({
      dice: '6d4',
      targets: 1,
      later: '4d4',
    });
  });

  test('the creatures it reaches stay when nothing makes them grow', () => {
    const word = { dice: { count: 2, die: 4, more: 1 }, targets: { count: 6 } };
    expect(spellPower(spell(3), word, at(9, 4))).toStrictEqual({ dice: '3d4', targets: 6 });
  });

  test('its damage of another kind grows, or not, on its own', () => {
    const storm = {
      dice: { count: 2, die: 10, more: 1 },
      also: { dice: { count: 4, die: 6 } },
    };
    expect(spellPower(spell(4), storm, at(9, 6))).toStrictEqual({
      dice: '4d10',
      targets: 1,
      also: '4d6',
    });
    const column = { ...storm, also: { dice: { count: 5, die: 6, more: 1 } } };
    expect(spellPower(spell(4), column, at(9, 6)).also).toBe('7d6');
    const ray = { dice: { count: 10, die: 6, plus: 40, more: 3 } };
    expect(spellPower(spell(6), ray, at(13, 7)).dice).toBe('13d6+40');
  });
});

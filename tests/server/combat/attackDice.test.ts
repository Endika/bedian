import { describe, expect, test } from 'vitest';
import { attackSpec, criticalDamage, rollD20 } from '../../../src/server/combat/attackDice';
import type { RollDice } from '../../../src/server/combat/combatRoller';

describe('the notation of an attack roll', () => {
  test.each([
    ['normal', 5, '1d20+5'],
    ['normal', 0, '1d20+0'],
    ['normal', -3, '1d20-3'],
    ['advantage', 4, '2d20kh1+4'],
    ['disadvantage', -2, '2d20kl1-2'],
  ] as const)('%s with %i is %s', (mode, modifier, spec) => {
    expect(attackSpec(mode, modifier)).toBe(spec);
  });
});

describe('the damage of a critical hit', () => {
  test.each([
    ['1d8+3', '2d8+3'],
    ['2d6+3', '4d6+3'],
    ['d8', '2d8'],
    ['1d6+1d4+2', '2d6+2d4+2'],
    ['2d6-1', '4d6-1'],
    ['10d6', '20d6'],
    ['1d%', '2d%'],
    ['1D8', '2d8'],
  ])('%s is %s: the dice twice over, what is added as it is', (damage, doubled) => {
    expect(criticalDamage(damage)).toBe(doubled);
  });

  test('leaves a number as it is', () => {
    expect(criticalDamage('5')).toBe('5');
  });
});

describe('the d20 of a creature', () => {
  const asked = { purpose: 'Salvación', visibility: 'public', modifier: 2 } as const;
  const rolling = (...naturals: number[]) => {
    const requests: Parameters<RollDice>[0][] = [];
    const roll: RollDice = async (request) => {
      requests.push(request);
      const natural = naturals.shift() ?? 0;
      return {
        ok: true,
        roll: { id: `r${requests.length}`, spec: request.spec, total: natural + 2, natural },
      };
    };
    return { roll, requests };
  };

  test.each([
    ['normal', ['1d20+2', '1d20+2']],
    ['advantage', ['2d20kh1+2', '1d20+2']],
    ['disadvantage', ['2d20kl1+2', '2d20kl1+2']],
  ] as const)('that shows a 1 is rolled again once by who can: %s', async (mode, specs) => {
    const { roll, requests } = rolling(1, 1, 15);
    expect(await rollD20(roll, { rerollsOnes: true }, { ...asked, mode })).toMatchObject({
      roll: { id: 'r2', natural: 1 },
    });
    expect(requests).toStrictEqual(
      specs.map((spec) => ({ purpose: 'Salvación', visibility: 'public', spec })),
    );
  });

  test.each([
    [{ rerollsOnes: true }, 2],
    [{ rerollsOnes: false }, 1],
    [{}, 1],
  ])('stands for %o when it shows %i', async (creature, natural) => {
    const { roll, requests } = rolling(natural, 20);
    expect(await rollD20(roll, creature, { ...asked, mode: 'normal' })).toMatchObject({
      roll: { natural },
    });
    expect(requests).toHaveLength(1);
  });

  test('that cannot be rolled is not rolled again', async () => {
    const failed = { ok: false, error: 'unavailable' } as const;
    const result = rollD20(async () => failed, { rerollsOnes: true }, { ...asked, mode: 'normal' });
    expect(await result).toStrictEqual(failed);
  });
});

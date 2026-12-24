import { expect, test } from 'vitest';
import { paid } from '../../../src/domain/character/purse';
import { srdProfile } from './characterFixtures';

const { currencies } = await srdProfile();
const pay = (coins: Record<string, number>, amount: number, currencyId = 'gp') =>
  paid(coins, currencies, { currencyId, amount });

test('pays with the coins asked for, down to the last one', () => {
  expect(pay({ gp: 12, sp: 3 }, 5)).toStrictEqual({ gp: 7, sp: 3 });
  expect(pay({ gp: 5 }, 5)).toStrictEqual({ gp: 0 });
});

test('makes up what is missing with smaller coins, the largest of them first', () => {
  expect(pay({ gp: 1, ep: 1, sp: 20 }, 2)).toStrictEqual({ gp: 0, ep: 0, sp: 15 });
});

test('breaks the next larger coin and gives the change in the largest coins', () => {
  expect(pay({ pp: 2 }, 3)).toStrictEqual({ gp: 7, ep: 0, sp: 0, cp: 0, pp: 1 });
  expect(pay({ gp: 1, pp: 1 }, 25, 'sp')).toStrictEqual({ gp: 8, pp: 0, ep: 1, sp: 0, cp: 0 });
});

test('is not possible with too few coins or a coin that is not of these rules', () => {
  expect(pay({ gp: 1, sp: 9 }, 2)).toBeNull();
  expect(pay({}, 1)).toBeNull();
  expect(pay({ gp: 5 }, 1, 'euro')).toBeNull();
});

test('goes by what the coins are worth, whatever their order, and adds the change to what is held', () => {
  const coin = (id: string, valueInBase: number) => ({
    id,
    name: id,
    abbreviation: id,
    valueInBase,
  });
  const odd = [coin('crown', 100), coin('bit', 10), coin('star', 500), coin('mark', 30)];
  const cost = { currencyId: 'crown', amount: 1 };
  expect(paid({ bit: 5, mark: 4 }, odd, cost)).toStrictEqual({ bit: 7, mark: 0, crown: 0 });
  expect(paid({ bit: 10, mark: 1, star: 1 }, odd, cost)).toStrictEqual({
    bit: 3,
    mark: 0,
    crown: 0,
    star: 1,
  });
  expect(paid({ star: 1 }, odd, cost)).toStrictEqual({ bit: 0, mark: 0, crown: 4, star: 0 });
});

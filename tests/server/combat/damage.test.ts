import { describe, expect, test } from 'vitest';
import { srdCombat } from '../../../src/domain/mechanics/srd/srdCombat';
import { hurt } from '../../../src/server/combat/damage';
import { boardToken } from '../board/boardFixtures';

const creature = (hp: number | null, max = 10) =>
  boardToken({ id: 'orc', side: 'foe', ownerId: null, hpCurrent: hp, hpMax: max });
const hero = (hp: number, over: object = {}) =>
  boardToken({ id: 'hero', characterId: 'ch', hpCurrent: hp, hpMax: 10, ...over });
const NO_TEMP = { crit: false, temporaryHitPoints: 0 };

describe('damage to a creature', () => {
  test('takes hit points off the token and leaves it up', () => {
    expect(hurt(srdCombat, creature(10), 4, NO_TEMP)).toStrictEqual({
      token: { id: 'orc', hpCurrent: 6 },
      sheet: null,
      fell: null,
      fainted: false,
    });
  });

  test('drops it to 0 and down, and a creature does not become unconscious', () => {
    expect(hurt(srdCombat, creature(3), 3, NO_TEMP)).toStrictEqual({
      token: { id: 'orc', hpCurrent: 0 },
      sheet: null,
      fell: 'down',
      fainted: false,
    });
    expect(hurt(srdCombat, creature(3), 9, NO_TEMP).fell).toBe('down');
  });

  test('kills it outright when what is left over reaches its maximum', () => {
    const killed = hurt(srdCombat, creature(3, 10), 13, NO_TEMP);
    expect(killed).toMatchObject({ token: { hpCurrent: 0 }, fell: 'dead' });
  });

  test('says nothing of a fall for one that was down already', () => {
    expect(hurt(srdCombat, creature(0), 2, NO_TEMP).fell).toBeNull();
  });
});

describe('damage to a character', () => {
  test('is on the sheet, and the token keeps a copy of what is left', () => {
    expect(hurt(srdCombat, hero(10), 4, NO_TEMP)).toStrictEqual({
      token: { id: 'hero', hpCurrent: 6 },
      sheet: { characterId: 'ch', current: 6, temporary: 0 },
      fell: null,
      fainted: false,
    });
  });

  test('is taken from the temporary hit points first, which stay on the sheet', () => {
    const absorbed = hurt(srdCombat, hero(10), 3, { crit: false, temporaryHitPoints: 5 });
    expect(absorbed.sheet).toStrictEqual({ characterId: 'ch', current: 10, temporary: 2 });
    expect(absorbed.token).toStrictEqual({ id: 'hero', hpCurrent: 10 });
    const through = hurt(srdCombat, hero(10), 8, { crit: false, temporaryHitPoints: 5 });
    expect(through.sheet).toStrictEqual({ characterId: 'ch', current: 7, temporary: 0 });
  });

  test('drops it to 0 dying and unconscious, with no death saves yet', () => {
    expect(hurt(srdCombat, hero(3), 5, NO_TEMP)).toStrictEqual({
      token: {
        id: 'hero',
        hpCurrent: 0,
        deathSuccesses: 0,
        deathFailures: 0,
        stable: false,
        conditions: ['unconscious'],
      },
      sheet: { characterId: 'ch', current: 0, temporary: 0 },
      fell: 'dying',
      fainted: true,
    });
  });

  test('keeps the conditions it has and does not faint twice', () => {
    expect(
      hurt(srdCombat, hero(3, { conditions: ['prone'] }), 3, NO_TEMP).token.conditions,
    ).toStrictEqual(['prone', 'unconscious']);
    const already = hurt(srdCombat, hero(3, { conditions: ['unconscious'] }), 3, NO_TEMP);
    expect(already.fainted).toBe(false);
    expect(already.token.conditions).toBeUndefined();
  });

  test('kills it outright at 3 failed death saves, which the token must say', () => {
    const killed = hurt(srdCombat, hero(2), 12, NO_TEMP);
    expect(killed).toMatchObject({
      token: { hpCurrent: 0, deathFailures: 3, stable: false },
      fell: 'dead',
      fainted: true,
    });
  });

  test('fails a death save when it is hit at 0, two on a critical hit, and says no more', () => {
    const dying = hero(0, { deathSaves: { successes: 1, failures: 0, stable: false } });
    expect(hurt(srdCombat, dying, 2, NO_TEMP)).toMatchObject({
      token: { deathSuccesses: 1, deathFailures: 1, stable: false },
      fell: null,
      fainted: false,
    });
    expect(
      hurt(srdCombat, dying, 2, { crit: true, temporaryHitPoints: 0 }).token.deathFailures,
    ).toBe(2);
  });

  test('is dead at the third failure, and a stable one starts failing again from none', () => {
    const last = hero(0, { deathSaves: { successes: 0, failures: 2, stable: false } });
    expect(hurt(srdCombat, last, 1, NO_TEMP)).toMatchObject({
      token: { deathFailures: 3 },
      fell: 'dead',
    });
    const stable = hero(0, { deathSaves: { successes: 3, failures: 1, stable: true } });
    expect(hurt(srdCombat, stable, 1, NO_TEMP).token).toMatchObject({
      deathSuccesses: 0,
      deathFailures: 2,
      stable: false,
    });
  });
});

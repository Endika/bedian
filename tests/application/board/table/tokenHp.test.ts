import { describe, expect, test } from 'vitest';
import {
  asksHp,
  clearHpCommand,
  HP_AMOUNT_MESSAGE,
  HP_CURRENT_MESSAGE,
  hitPointsOf,
  hpCommand,
  hpFormOf,
  wholeNumber,
} from '../../../../src/application/board/table/tokenHp';
import { boardToken } from '../../../server/board/boardFixtures';

const orc = (over = {}) =>
  boardToken({ side: 'foe', ownerId: null, label: 'Orco', hpCurrent: 10, hpMax: 20, ...over });
const sheet = (over = {}) => orc({ side: 'party', characterId: 'c1', label: 'Aldara', ...over });
const typed = (amount: string, max = '') => ({ amount, max });
const patched = (hp: { current: number; max: number } | null) =>
  expect.objectContaining({ patch: { hp } });

describe('wholeNumber', () => {
  test.each([[' 42 ', 42]])('%j is %i', (text, number) => {
    expect(wholeNumber(text)).toBe(number);
  });
});

describe('hitPointsOf and keepsMaximum', () => {
  test('a token has them when it has both numbers', () => {
    expect(hitPointsOf(orc())).toStrictEqual({ current: 10, max: 20 });
    expect(hitPointsOf(orc({ hpCurrent: null }))).toBeNull();
    expect(hitPointsOf(orc({ hpMax: null }))).toBeNull();
    expect(hitPointsOf(orc({ hpCurrent: 0 }))).toStrictEqual({ current: 0, max: 20 });
  });
});

describe('asksHp', () => {
  test('is the step that holds a kind of change, and no other', () => {
    expect(asksHp({ hp: 'heal' })).toBe(true);
    expect(asksHp({ cover: 'foe' })).toBe(false);
    expect(asksHp('rename')).toBe(false);
    expect(asksHp(null)).toBe(false);
  });
});

describe('damage', () => {
  test('takes it off and says what is left', () => {
    expect(hpCommand(orc(), 'damage', typed('4'))).toStrictEqual({
      kind: 'patch',
      patch: { hp: { current: 6, max: 20 } },
      done: '«Orco» recibe 4 de daño y se queda con 6 de 20 PG.',
    });
  });

  test('stops at 0 and says it falls', () => {
    expect(hpCommand(orc(), 'damage', typed('50'))).toStrictEqual({
      kind: 'patch',
      patch: { hp: { current: 0, max: 20 } },
      done: '«Orco» recibe 50 de daño y cae a 0 PG.',
    });
  });

  test('on a creature that is down already changes nothing', () => {
    expect(hpCommand(orc({ hpCurrent: 0 }), 'damage', typed('3'))).toBeNull();
  });

  test.each(['10000'])('%j is refused with the reason', (text) => {
    expect(hpCommand(orc(), 'damage', typed(text))).toStrictEqual({
      kind: 'invalid',
      message: HP_AMOUNT_MESSAGE,
    });
  });
});

describe('healing', () => {
  test('adds it and says what there is', () => {
    expect(hpCommand(orc(), 'heal', typed('4'))).toStrictEqual({
      kind: 'patch',
      patch: { hp: { current: 14, max: 20 } },
      done: '«Orco» recupera 4 PG y tiene 14 de 20.',
    });
  });
});

describe('setting', () => {
  test('replaces what is left and the maximum, saying so', () => {
    expect(hpCommand(orc(), 'set', typed('5', '30'))).toStrictEqual({
      kind: 'patch',
      patch: { hp: { current: 5, max: 30 } },
      done: '«Orco» queda con 5 de 30 PG.',
    });
  });

  test('gives hit points to a token that has none', () => {
    expect(hpCommand(orc({ hpCurrent: null, hpMax: null }), 'set', typed('7', '7'))).toStrictEqual(
      patched({ current: 7, max: 7 }),
    );
  });

  test('to what the token already has changes nothing', () => {
    expect(hpCommand(orc(), 'set', typed('10', '20'))).toBeNull();
  });

  test('a change of only the maximum, or only what is left, is a change', () => {
    expect(hpCommand(orc(), 'set', typed('10', '25'))).toStrictEqual(
      patched({ current: 10, max: 25 }),
    );
    expect(hpCommand(orc(), 'set', typed('11', '20'))).toStrictEqual(
      patched({ current: 11, max: 20 }),
    );
  });

  test('of a character keeps the maximum of its sheet, whatever is typed for it', () => {
    expect(hpCommand(sheet(), 'set', typed('5', '99'))).toStrictEqual(
      patched({ current: 5, max: 20 }),
    );
  });

  test('of a character whose sheet has none refuses', () => {
    expect(hpCommand(sheet({ hpCurrent: null, hpMax: null }), 'set', typed('5'))).toStrictEqual({
      kind: 'invalid',
      message: HP_CURRENT_MESSAGE,
    });
  });
});

describe('clearHpCommand', () => {
  test('takes the hit points away and says so', () => {
    expect(clearHpCommand(orc())).toStrictEqual({
      kind: 'patch',
      patch: { hp: null },
      done: '«Orco» deja de llevar la cuenta de sus PG.',
    });
  });
});

describe('hpFormOf', () => {
  test('is nothing at a step that is not about hit points', () => {
    expect(hpFormOf(orc(), 'root', null)).toBeNull();
  });

  test('asks the damage with nothing in it, and no maximum', () => {
    expect(hpFormOf(orc(), { hp: 'damage' }, null)).toStrictEqual({
      key: 'hp-damage',
      title: 'Puntos de golpe de Orco',
      ask: 'Daño recibido',
      withMax: false,
      amount: '',
      max: '20',
      error: null,
    });
  });

  test('sets from what the token has, with the maximum for a token that is no character', () => {
    expect(hpFormOf(orc(), { hp: 'set' }, 'mal')).toStrictEqual({
      key: 'hp-set',
      title: 'Puntos de golpe de Orco',
      ask: 'PG actuales',
      withMax: true,
      amount: '10',
      max: '20',
      error: 'mal',
    });
  });

  test('a token with none starts empty', () => {
    expect(hpFormOf(orc({ hpCurrent: null, hpMax: null }), { hp: 'set' }, null)).toMatchObject({
      amount: '',
      max: '',
    });
  });
});

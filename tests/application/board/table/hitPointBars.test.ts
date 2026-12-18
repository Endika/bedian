import { describe, expect, test } from 'vitest';
import {
  barFill,
  HP_STATE_LABELS,
  hpMarks,
  hpSummary,
} from '../../../../src/application/board/table/hitPointBars';
import { HP_STATES } from '../../../../src/domain/board/hitPoints';
import { boardToken } from '../../../server/board/boardFixtures';

const foe = (over = {}) =>
  boardToken({ id: 'f1', side: 'foe', ownerId: null, label: 'Orco', x: 3, y: 4, size: 2, ...over });
const ally = (over = {}) => boardToken({ id: 'p1', side: 'party', label: 'Aldara', ...over });

describe('the words for a state', () => {
  test('are one for each state', () => {
    expect(Object.keys(HP_STATE_LABELS).sort()).toStrictEqual([...HP_STATES].sort());
    expect(HP_STATE_LABELS).toStrictEqual({
      unhurt: 'Ileso',
      hurt: 'Herido',
      bloodied: 'Malherido',
      down: 'Caído',
    });
  });
});

describe('the marks of the game master', () => {
  test('hold the numbers of every token that has some, and their state from them', () => {
    const marks = hpMarks(
      [foe({ hpCurrent: 5, hpMax: 20 }), ally({ hpCurrent: 20, hpMax: 20 })],
      true,
    );
    expect(marks).toStrictEqual([
      {
        id: 'f1',
        x: 3,
        y: 4,
        size: 2,
        state: 'bloodied',
        numbers: { current: 5, max: 20 },
        text: 'Orco: 5 de 20 PG, malherido',
      },
      {
        id: 'p1',
        x: 0,
        y: 0,
        size: 1,
        state: 'unhurt',
        numbers: { current: 20, max: 20 },
        text: 'Aldara: 20 de 20 PG, ileso',
      },
    ]);
  });

  test('leave out a token with none to count', () => {
    expect(hpMarks([foe(), ally()], true)).toStrictEqual([]);
  });

  test('call a token at 0 down, which stays on the board', () => {
    expect(hpMarks([foe({ hpCurrent: 0, hpMax: 9 })], true)[0]).toMatchObject({
      state: 'down',
      text: 'Orco: 0 de 9 PG, caído',
    });
  });
});

describe('the marks of a player', () => {
  test('hold the numbers of the party', () => {
    expect(hpMarks([ally({ hpCurrent: 7, hpMax: 9 })], false)[0]).toMatchObject({
      numbers: { current: 7, max: 9 },
      state: 'hurt',
    });
  });

  test('hold only the state of anyone else, as the server tells it', () => {
    expect(hpMarks([foe({ hpState: 'hurt' })], false)).toStrictEqual([
      { id: 'f1', x: 3, y: 4, size: 2, state: 'hurt', numbers: null, text: 'Orco: herido' },
    ]);
  });

  test('never hold the numbers of a foe or a neutral, even if they reached the screen', () => {
    const marks = hpMarks(
      [
        foe({ hpCurrent: 3, hpMax: 20 }),
        foe({ id: 'n1', side: 'neutral', hpCurrent: 1, hpMax: 2 }),
      ],
      false,
    );
    expect(marks.map(({ numbers }) => numbers)).toStrictEqual([null, null]);
    expect(marks.map(({ state }) => state)).toStrictEqual(['bloodied', 'bloodied']);
    expect(marks.map(({ text }) => text)).toStrictEqual(['Orco: malherido', 'Orco: malherido']);
  });

  test('leave out a token that has neither numbers nor a state', () => {
    expect(hpMarks([foe({ hpState: null })], false)).toStrictEqual([]);
  });
});

describe('hpSummary', () => {
  test('tells every mark in words', () => {
    const marks = hpMarks([foe({ hpCurrent: 5, hpMax: 20 }), ally({ hpState: 'hurt' })], true);
    expect(hpSummary(marks)).toBe('Puntos de golpe: Orco: 5 de 20 PG, malherido; Aldara: herido.');
  });

  test('says nothing when there is nothing to say', () => {
    expect(hpSummary([])).toBe('');
  });
});

describe('barFill', () => {
  test.each([
    [{ current: 5, max: 20 }, 0.25],
    [{ current: 20, max: 20 }, 1],
    [{ current: 0, max: 20 }, 0],
    [{ current: -4, max: 20 }, 0],
  ])('%j fills %d of the bar', (hp, fill) => {
    expect(barFill(hp)).toBe(fill);
  });
});

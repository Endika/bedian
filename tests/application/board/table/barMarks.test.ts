import { describe, expect, test } from 'vitest';
import { barMarks, barsSummary } from '../../../../src/application/board/table/barMarks';
import { DEFAULT_BAR_COLORS } from '../../../../src/domain/campaign/barColors';
import { boardToken } from '../../../server/board/boardFixtures';

const fuerza = { name: 'Fuerza', current: 4, max: 10, extra: 5, shown: true };
const magia = { name: 'Magia', current: 3, max: 3, extra: 0, shown: false };
const orc = (bars = [fuerza, null, magia]) =>
  boardToken({ id: 'f1', label: 'Orco', x: 3, y: 4, size: 2, bars });

describe('barMarks', () => {
  test('draws each bar the token holds with the colour of its place, in the order of the places', () => {
    expect(barMarks([orc()], ['#ffff00', '#00ff00', '#102030'], new Set())).toStrictEqual([
      {
        id: 'f1',
        x: 3,
        y: 4,
        size: 2,
        aboveHp: false,
        bars: [
          {
            place: 0,
            color: '#ffff00',
            ink: '#000000',
            left: 0.4,
            extra: 0.5,
            numbers: '9/10 (+5)',
            text: 'Fuerza 9/10 (+5)',
          },
          {
            place: 2,
            color: '#102030',
            ink: '#ffffff',
            left: 1,
            extra: 0,
            numbers: '3/3',
            text: 'Magia 3/3',
          },
        ],
      },
    ]);
  });

  test('puts the bars over the hit points of the tokens that draw them', () => {
    const [mark] = barMarks([orc()], DEFAULT_BAR_COLORS, new Set(['f1']));
    expect(mark?.aboveHp).toBe(true);
  });

  test('leaves out the tokens with no bars', () => {
    expect(barMarks([orc([null, null, null])], DEFAULT_BAR_COLORS, new Set())).toStrictEqual([]);
  });
});

describe('barsSummary', () => {
  test('tells the bars of each token in words', () => {
    const tokens = [orc(), boardToken({ id: 'p1', label: 'Aldara', bars: [null, magia, null] })];
    expect(barsSummary(barMarks(tokens, DEFAULT_BAR_COLORS, new Set()), tokens)).toBe(
      'Barras: Orco: Fuerza 9/10 (+5), Magia 3/3; Aldara: Magia 3/3.',
    );
  });

  test('is empty when there are none', () => {
    expect(barsSummary([], [])).toBe('');
  });
});

import { describe, expect, test } from 'vitest';
import { CLUE_SENSE_HELP, clueReachText } from '../../../../src/application/board/editor/clueHelp';
import { CLUE_SENSES } from '../../../../src/domain/board/GridMap';

describe('the help for a clue', () => {
  test('says what each sense needs', () => {
    expect(CLUE_SENSES.map((sense) => CLUE_SENSE_HELP[sense])).toStrictEqual([
      'Hay que ver el sitio: con luz suficiente y sin muros ni puertas cerradas en medio.',
      'Se oye con luz o sin ella; un muro o una puerta cerrada lo apagan, y quien no oye no lo nota.',
      'Se huele con luz o sin ella; un muro o una puerta cerrada lo apagan.',
    ]);
  });

  test('puts the reach in cells in a straight line and in the unit of the table', () => {
    expect(clueReachText(10, 5, 'ft')).toBe(
      'Se nota hasta 2 casillas de la zona, en línea recta (10 pies).',
    );
    expect(clueReachText(10, 5, 'm')).toBe(
      'Se nota hasta 2 casillas de la zona, en línea recta (3 m).',
    );
    expect(clueReachText(5, 5, 'ft')).toContain('hasta 1 casilla de la zona');
    expect(clueReachText(14, 5, 'ft')).toContain('hasta 2 casillas');
    expect(clueReachText(25, 10, 'ft')).toContain('hasta 2 casillas');
  });

  test('is the zone itself when the reach is less than a cell', () => {
    expect(clueReachText(5, 10, 'ft')).toBe('Se nota solo desde la propia zona (5 pies).');
  });
});

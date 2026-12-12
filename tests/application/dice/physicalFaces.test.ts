import { describe, expect, test } from 'vitest';
import {
  faceOutOfRangeMessage,
  MISSING_FACE_MESSAGE,
} from '../../../src/application/dice/messages';
import { checkFaces, faceSlots } from '../../../src/application/dice/physicalFaces';

describe('faceSlots', () => {
  test('gives one slot for each die, numbering the dice of the same kind together', () => {
    expect(faceSlots('2d6+1d8+1d6')).toStrictEqual([
      { sides: 6, label: 'd6 n.º 1' },
      { sides: 6, label: 'd6 n.º 2' },
      { sides: 8, label: 'd8 n.º 1' },
      { sides: 6, label: 'd6 n.º 3' },
    ]);
  });

  test('reads every die the table offers, a d% as a d100, and a kept group as all its dice', () => {
    for (const sides of [4, 6, 8, 10, 12, 20, 100]) {
      expect(faceSlots(`1d${sides}`)).toStrictEqual([{ sides, label: `d${sides} n.º 1` }]);
    }
    expect(faceSlots('d%')).toStrictEqual([{ sides: 100, label: 'd100 n.º 1' }]);
    expect(faceSlots('4d6kh3')).toHaveLength(4);
    expect(faceSlots(' 1d6[6-5-4(3)] ')).toStrictEqual([{ sides: 6, label: 'd6 n.º 1' }]);
  });

  test('is null for a notation that is not one, or has no dice', () => {
    for (const notation of ['', '  ', 'banana', '3', '2d', '0d6', '1d1', '1d6+']) {
      expect(faceSlots(notation)).toBeNull();
    }
  });

  test('rethrows what is not a notation error', () => {
    expect(() => faceSlots(null as never)).toThrow(TypeError);
  });
});

describe('checkFaces', () => {
  const slots = faceSlots('1d4+1d20+1d100') ?? [];

  test('gives the faces when every one fits its own die', () => {
    expect(checkFaces(slots, ['4', '20', '100'])).toStrictEqual({
      problems: [null, null, null],
      faces: [4, 20, 100],
    });
    expect(checkFaces(slots, ['1', '1', '1'])).toStrictEqual({
      problems: [null, null, null],
      faces: [1, 1, 1],
    });
  });

  test('ignores spaces around a number', () => {
    expect(checkFaces(slots, [' 2 ', '3', '4']).faces).toStrictEqual([2, 3, 4]);
  });

  test('says which die is out of range, with its sides, at both ends', () => {
    expect(checkFaces(slots, ['0', '21', '101'])).toStrictEqual({
      problems: [faceOutOfRangeMessage(4), faceOutOfRangeMessage(20), faceOutOfRangeMessage(100)],
      faces: null,
    });
    expect(checkFaces(slots, ['5', '20', '100']).problems).toStrictEqual([
      faceOutOfRangeMessage(4),
      null,
      null,
    ]);
  });

  test('asks for a whole number when there is none, or it is not one', () => {
    for (const bad of ['', ' ', 'x', '1.5', '-1', '+1', '1e1', '12345', '３']) {
      expect(checkFaces(slots, [bad, '1', '1'])).toStrictEqual({
        problems: [MISSING_FACE_MESSAGE, null, null],
        faces: null,
      });
    }
  });

  test('asks for the dice that were left out', () => {
    expect(checkFaces(slots, ['1']).problems).toStrictEqual([
      null,
      MISSING_FACE_MESSAGE,
      MISSING_FACE_MESSAGE,
    ]);
  });

  test('ignores what is typed beyond the dice', () => {
    expect(checkFaces(slots, ['1', '1', '1', '9']).faces).toStrictEqual([1, 1, 1]);
  });
});

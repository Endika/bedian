import { describe, expect, it } from 'vitest';
import { dieSlots, outcomeFromFaces } from '../../../src/domain/dice/outcomeFromFaces';
import { parseDiceSpec } from '../../../src/domain/dice/parseDiceSpec';
import { rollDice } from '../../../src/domain/dice/rollDice';
import { sequenceRng } from '../../fakes/sequenceRng';

const faces = (notation: string, values: number[]) =>
  outcomeFromFaces(parseDiceSpec(notation), values);

describe('dieSlots', () => {
  it('lists one slot per die, in the order of the notation', () => {
    expect(dieSlots(parseDiceSpec('2d6+1d8+3-1d4'))).toStrictEqual([
      { term: 0, sides: 6 },
      { term: 0, sides: 6 },
      { term: 1, sides: 8 },
      { term: 3, sides: 4 },
    ]);
  });

  it('counts a d% as a d100 and a kept group by every die it rolls', () => {
    expect(dieSlots(parseDiceSpec('d%'))).toStrictEqual([{ term: 0, sides: 100 }]);
    expect(dieSlots(parseDiceSpec('4d6kh3'))).toHaveLength(4);
  });
});

describe('outcomeFromFaces', () => {
  it('gives the same outcome as rolling those faces, for every kind of notation', () => {
    const cases: [string, number[]][] = [
      ['2d6+3', [4, 5]],
      ['4d6kh3', [2, 6, 3, 5]],
      ['2d20kl1+5>=15', [12, 9]],
      ['1d6[6-5-4(3)]', [3]],
      ['1d8-1d4+2<7', [8, 1]],
      ['d%', [100]],
    ];
    for (const [notation, values] of cases) {
      const spec = parseDiceSpec(notation);
      expect(outcomeFromFaces(spec, values)).toStrictEqual({
        ok: true,
        outcome: rollDice(spec, sequenceRng(values)),
      });
    }
  });

  it('keeps the highest three of four dice and marks the other as discarded', () => {
    const result = faces('4d6kh3', [2, 6, 3, 5]);
    expect(result.ok && result.outcome.total).toBe(14);
    expect(result.ok && result.outcome.dice.map((die) => die.discarded)).toStrictEqual([
      true,
      false,
      false,
      false,
    ]);
  });

  it('decides success and the hit verdict from the faces', () => {
    const success = faces('1d20+5>=15', [10]);
    expect(success.ok && success.outcome.success).toBe(true);
    expect(faces('1d20+5>=15', [9])).toHaveProperty('outcome.success', false);
    expect(faces('1d6[6-5-4(3)]', [3])).toHaveProperty('outcome.hit', 'hits-if-slow');
    expect(faces('1d6[6-5-4(3)]', [5])).toHaveProperty('outcome.hit', 'hits');
    expect(faces('1d6[6-5-4(3)]', [1])).toHaveProperty('outcome.hit', 'miss');
  });

  it('accepts the first and the last face of a die and refuses the ones beside them', () => {
    for (const [notation, sides] of [
      ['1d4', 4],
      ['1d6', 6],
      ['1d8', 8],
      ['1d10', 10],
      ['1d12', 12],
      ['1d20', 20],
      ['1d100', 100],
    ] as const) {
      expect(faces(notation, [1]).ok).toBe(true);
      expect(faces(notation, [sides]).ok).toBe(true);
      expect(faces(notation, [0])).toStrictEqual({ ok: false, problem: 'face_out_of_range' });
      expect(faces(notation, [sides + 1])).toStrictEqual({
        ok: false,
        problem: 'face_out_of_range',
      });
    }
  });

  it('checks every die against its own sides, not the first one', () => {
    expect(faces('1d4+1d20', [4, 20]).ok).toBe(true);
    expect(faces('1d4+1d20', [5, 20])).toHaveProperty('problem', 'face_out_of_range');
    expect(faces('1d20+1d4', [20, 5])).toHaveProperty('problem', 'face_out_of_range');
    expect(faces('2d6', [6, 7])).toHaveProperty('problem', 'face_out_of_range');
  });

  it('refuses negative, fractional and non-finite faces', () => {
    for (const bad of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(faces('1d6', [bad])).toStrictEqual({ ok: false, problem: 'face_out_of_range' });
    }
  });

  it('refuses a count that does not match, with too few or too many faces', () => {
    expect(faces('2d6', [3])).toStrictEqual({ ok: false, problem: 'wrong_count' });
    expect(faces('2d6', [3, 4, 5])).toStrictEqual({ ok: false, problem: 'wrong_count' });
    expect(faces('2d6', [])).toStrictEqual({ ok: false, problem: 'wrong_count' });
    expect(faces('4d6kh3', [1, 2, 3])).toStrictEqual({ ok: false, problem: 'wrong_count' });
    expect(faces('1d6+1d8', [1])).toStrictEqual({ ok: false, problem: 'wrong_count' });
  });

  it('reports the count before looking at the faces', () => {
    expect(faces('1d6', [99, 99])).toHaveProperty('problem', 'wrong_count');
  });
});

import { describe, expect, it } from 'vitest';
import type { DiceGroup, DiceSpec } from '../../../src/domain/dice/DiceSpec';
import { DiceSpecError, type DiceSpecReason } from '../../../src/domain/dice/DiceSpecError';
import { parseDiceSpec } from '../../../src/domain/dice/parseDiceSpec';

const group = (count: number, sides: number, extra: Partial<DiceGroup> = {}): DiceGroup => ({
  kind: 'dice',
  sign: 1,
  count,
  sides,
  keep: null,
  hit: null,
  ...extra,
});
const constant = (value: number) => ({ kind: 'constant' as const, value });

const valid: [string, DiceSpec][] = [
  ['1d20', { terms: [group(1, 20)], comparison: null }],
  ['d20', { terms: [group(1, 20)], comparison: null }],
  ['D20', { terms: [group(1, 20)], comparison: null }],
  ['3d6', { terms: [group(3, 6)], comparison: null }],
  ['d%', { terms: [group(1, 100)], comparison: null }],
  ['2d%', { terms: [group(2, 100)], comparison: null }],
  ['1d2', { terms: [group(1, 2)], comparison: null }],
  ['1d1000', { terms: [group(1, 1000)], comparison: null }],
  ['100d6', { terms: [group(100, 6)], comparison: null }],
  ['1d8+1d6+3', { terms: [group(1, 8), group(1, 6), constant(3)], comparison: null }],
  ['1d20-2', { terms: [group(1, 20), constant(-2)], comparison: null }],
  ['1d20+1000', { terms: [group(1, 20), constant(1000)], comparison: null }],
  ['1d20-1000', { terms: [group(1, 20), constant(-1000)], comparison: null }],
  ['1d20-0', { terms: [group(1, 20), constant(0)], comparison: null }],
  ['-1d4+1d8', { terms: [group(1, 4, { sign: -1 }), group(1, 8)], comparison: null }],
  ['+1d4', { terms: [group(1, 4)], comparison: null }],
  ['3+1d4', { terms: [constant(3), group(1, 4)], comparison: null }],
  ['2d20kh1', { terms: [group(2, 20, { keep: { mode: 'high', count: 1 } })], comparison: null }],
  ['2D20KL1', { terms: [group(2, 20, { keep: { mode: 'low', count: 1 } })], comparison: null }],
  ['4d6kh3', { terms: [group(4, 6, { keep: { mode: 'high', count: 3 } })], comparison: null }],
  ['4d6kh4', { terms: [group(4, 6, { keep: { mode: 'high', count: 4 } })], comparison: null }],
  ['20d6kh10', { terms: [group(20, 6, { keep: { mode: 'high', count: 10 } })], comparison: null }],
  [
    '1d20+5>=15',
    { terms: [group(1, 20), constant(5)], comparison: { operator: '>=', target: 15 } },
  ],
  ['1d100<=45', { terms: [group(1, 100)], comparison: { operator: '<=', target: 45 } }],
  ['1d20>10', { terms: [group(1, 20)], comparison: { operator: '>', target: 10 } }],
  ['1d20<10', { terms: [group(1, 20)], comparison: { operator: '<', target: 10 } }],
  ['1d6=6', { terms: [group(1, 6)], comparison: { operator: '=', target: 6 } }],
  ['1d20>=-3', { terms: [group(1, 20)], comparison: { operator: '>=', target: -3 } }],
  ['1d20>=+3', { terms: [group(1, 20)], comparison: { operator: '>=', target: 3 } }],
  ['1d20>=1000', { terms: [group(1, 20)], comparison: { operator: '>=', target: 1000 } }],
  ['1d20>=-1000', { terms: [group(1, 20)], comparison: { operator: '>=', target: -1000 } }],
  [
    '1d6[6-5-4(3)]',
    { terms: [group(1, 6, { hit: { faces: [6, 5, 4], slowTargetFace: 3 } })], comparison: null },
  ],
  [
    'd6[6-5(4)]',
    { terms: [group(1, 6, { hit: { faces: [6, 5], slowTargetFace: 4 } })], comparison: null },
  ],
  [
    '1d6[6]',
    { terms: [group(1, 6, { hit: { faces: [6], slowTargetFace: null } })], comparison: null },
  ],
  [
    '1d6[1-2-3-4-5-6]',
    {
      terms: [group(1, 6, { hit: { faces: [1, 2, 3, 4, 5, 6], slowTargetFace: null } })],
      comparison: null,
    },
  ],
  [
    '1d6[1(6)]',
    { terms: [group(1, 6, { hit: { faces: [1], slowTargetFace: 6 } })], comparison: null },
  ],
];

const invalid: [string, DiceSpecReason][] = [
  ['', 'syntax'],
  ['d', 'syntax'],
  ['20', 'syntax'],
  ['5+3', 'syntax'],
  ['>=5', 'syntax'],
  ['1d20 + 5', 'syntax'],
  [' 1d20', 'syntax'],
  ['1d20+', 'syntax'],
  ['1d20++3', 'syntax'],
  ['1d201d6', 'syntax'],
  ['1d6 1d6', 'syntax'],
  ['1d6d6', 'syntax'],
  ['xd6', 'syntax'],
  ['1d6k1', 'syntax'],
  ['1d6kh', 'syntax'],
  ['1d6kx1', 'syntax'],
  ['1d6kh1kh1', 'syntax'],
  ['1d%%', 'syntax'],
  ['1d-6', 'syntax'],
  ['1d6.5', 'syntax'],
  ['1d20>=', 'syntax'],
  ['1d20>=a', 'syntax'],
  ['1d20==5', 'syntax'],
  ['1d20=>5', 'syntax'],
  ['1d20>=5>=3', 'syntax'],
  ['1d20>=5+1', 'syntax'],
  ['1d20>=5 ', 'syntax'],
  ['1d6[6', 'syntax'],
  ['1d6[6]x', 'syntax'],
  ['1d6[6]kh1', 'syntax'],
  ['2d6+d20[', 'syntax'],
  ['0d6', 'no_dice'],
  ['101d6', 'too_many_dice'],
  ['9999999999999999999999d6', 'too_many_dice'],
  ['60d6+41d6', 'too_many_dice'],
  ['1d1', 'bad_sides'],
  ['1d0', 'bad_sides'],
  ['1d1001', 'bad_sides'],
  ['1d1+1d6', 'bad_sides'],
  ['1+1+1+1+1+1+1+1+1+1+1d6', 'too_many_terms'],
  ['1d20+1001', 'constant_out_of_range'],
  ['1d20-1001', 'constant_out_of_range'],
  ['1001+1d20', 'constant_out_of_range'],
  ['1d20>=1001', 'constant_out_of_range'],
  ['1d20>=-1001', 'constant_out_of_range'],
  ['2d20kh0', 'bad_keep'],
  ['2d20kl0', 'bad_keep'],
  ['2d20kh3', 'bad_keep'],
  ['1d20kh2', 'bad_keep'],
  ['1d6[]', 'bad_hit_faces'],
  ['1d6[0]', 'bad_hit_faces'],
  ['1d6[7]', 'bad_hit_faces'],
  ['1d6[6-6]', 'bad_hit_faces'],
  ['1d6[6(6)]', 'bad_hit_faces'],
  ['1d6[6(7)]', 'bad_hit_faces'],
  ['1d6[6(0)]', 'bad_hit_faces'],
  ['1d6[(3)]', 'bad_hit_faces'],
  ['1d6[6-]', 'bad_hit_faces'],
  ['1d6[6(3)(2)]', 'bad_hit_faces'],
  ['1d8[6]', 'bad_hit_faces'],
  ['2d6[6]', 'bad_hit_faces'],
  ['1d6[6]+1', 'bad_hit_faces'],
  ['1d6kh1[6]', 'bad_hit_faces'],
  ['1d6[x6]', 'bad_hit_faces'],
  ['1d6[06]', 'bad_hit_faces'],
  ['1d6[6-05]', 'bad_hit_faces'],
  ['1d6[6(03)]', 'bad_hit_faces'],
  ['1d6[6]+1d6', 'bad_hit_faces'],
  ['1d6+1d6[6]', 'bad_hit_faces'],
  ['1d6[6]>=1', 'bad_hit_faces'],
  ['2d6kh1[6]', 'bad_hit_faces'],
];

describe('parseDiceSpec', () => {
  it.each(valid)('reads %s', (notation, spec) => {
    expect(parseDiceSpec(notation)).toStrictEqual(spec);
  });

  it.each(invalid)('refuses %s with %s', (notation, reason) => {
    const attempt = () => parseDiceSpec(notation);
    expect(attempt).toThrow(DiceSpecError);
    expect(attempt).toThrow(expect.objectContaining({ reason, name: 'DiceSpecError' }));
  });

  it('accepts 10 terms and refuses 11', () => {
    expect(parseDiceSpec('1d6+1+1+1+1+1+1+1+1+1').terms).toHaveLength(10);
    expect(() => parseDiceSpec('1d6+1+1+1+1+1+1+1+1+1+1')).toThrow(
      expect.objectContaining({ reason: 'too_many_terms' }),
    );
  });

  it('accepts 100 dice in total and refuses 101', () => {
    expect(parseDiceSpec('50d6+50d8').terms).toHaveLength(2);
    expect(() => parseDiceSpec('50d6+51d8')).toThrow(
      expect.objectContaining({ reason: 'too_many_dice' }),
    );
  });

  it('accepts 64 characters and refuses 65', () => {
    const sixtyFour = `1d6>=${'0'.repeat(58)}1`;
    expect(sixtyFour).toHaveLength(64);
    expect(parseDiceSpec(sixtyFour).comparison).toStrictEqual({ operator: '>=', target: 1 });
    const sixtyFive = `1d6>=${'0'.repeat(59)}1`;
    expect(sixtyFive).toHaveLength(65);
    expect(() => parseDiceSpec(sixtyFive)).toThrow(expect.objectContaining({ reason: 'too_long' }));
  });

  it('measures the length before reading anything else', () => {
    expect(() => parseDiceSpec('x'.repeat(65))).toThrow(
      expect.objectContaining({ reason: 'too_long' }),
    );
  });

  it('keeps the notation in the error message for the logs', () => {
    expect(() => parseDiceSpec('1d1')).toThrow('bad_sides: "1d1"');
  });

  it('reads a negative zero as zero', () => {
    const [, zero] = parseDiceSpec('1d6-0').terms;
    expect(Object.is((zero as { value: number }).value, 0)).toBe(true);
  });
});

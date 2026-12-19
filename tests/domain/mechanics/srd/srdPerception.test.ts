import { describe, expect, it } from 'vitest';
import type { LightLevel } from '../../../../src/domain/board/visibility/lightLevels';
import type { SightSituation } from '../../../../src/domain/mechanics/PerceptionPolicy';
import { srdPerception } from '../../../../src/domain/mechanics/srd/srdPerception';

const situation = (overrides: Partial<SightSituation> = {}): SightSituation => ({
  light: 'bright',
  clearLine: true,
  conditions: [],
  exhaustion: 0,
  ...overrides,
});

const notice = (overrides: Partial<SightSituation> = {}) =>
  srdPerception.sight(situation(overrides));

describe('srdPerception: defaults', () => {
  it('looks for the hidden with Perception within 10 feet', () => {
    expect(srdPerception.defaultSkillId).toBe('perception');
    expect(srdPerception.noticeFeet).toBe(10);
  });
});

describe('srdPerception: passive score', () => {
  const plain = { advantage: false, disadvantage: false, penalty: 0 };

  it('is 10 plus the bonus, whatever its sign', () => {
    expect(srdPerception.passiveScore(0, plain)).toBe(10);
    expect(srdPerception.passiveScore(4, plain)).toBe(14);
    expect(srdPerception.passiveScore(-2, plain)).toBe(8);
  });

  it('is 5 more with advantage and 5 less with disadvantage', () => {
    expect(srdPerception.passiveScore(3, { ...plain, advantage: true })).toBe(18);
    expect(srdPerception.passiveScore(3, { ...plain, disadvantage: true })).toBe(8);
  });

  it('cancels advantage against disadvantage', () => {
    expect(srdPerception.passiveScore(3, { ...plain, advantage: true, disadvantage: true })).toBe(
      13,
    );
  });

  it('adds the penalty', () => {
    expect(srdPerception.passiveScore(3, { ...plain, penalty: -4 })).toBe(9);
    expect(
      srdPerception.passiveScore(3, { advantage: true, disadvantage: false, penalty: -4 }),
    ).toBe(14);
  });
});

describe('srdPerception: sight', () => {
  it('notices in bright light along a clear line with nothing against it', () => {
    expect(notice()).toEqual({ advantage: false, disadvantage: false, penalty: 0 });
  });

  it('notices nothing without a clear line', () => {
    expect(notice({ clearLine: false })).toBeNull();
  });

  it('has disadvantage in dim light and notices nothing in the dark', () => {
    expect(notice({ light: 'dim' })).toEqual({ advantage: false, disadvantage: true, penalty: 0 });
    expect(notice({ light: 'dark' })).toBeNull();
    const levels: LightLevel[] = ['bright', 'dim', 'dark'];
    expect(levels.map((light) => notice({ light, clearLine: false }))).toEqual([null, null, null]);
  });

  it.each(['blinded', 'incapacitated', 'paralyzed', 'petrified', 'stunned', 'unconscious'])(
    'notices nothing when %s, among other conditions',
    (id) => {
      expect(notice({ conditions: [id] })).toBeNull();
      expect(notice({ conditions: ['prone', id, 'poisoned'] })).toBeNull();
    },
  );

  it('has disadvantage when poisoned, once, together with dim light', () => {
    expect(notice({ conditions: ['poisoned'] })).toEqual({
      advantage: false,
      disadvantage: true,
      penalty: 0,
    });
    expect(notice({ conditions: ['poisoned'], light: 'dim' })?.disadvantage).toBe(true);
    expect(notice({ conditions: ['prone', 'frightened'] })?.disadvantage).toBe(false);
  });

  it('takes 2 off for each level of exhaustion', () => {
    expect(notice({ exhaustion: 1 })?.penalty).toBe(-2);
    expect(notice({ exhaustion: 3 })?.penalty).toBe(-6);
    expect(notice({ exhaustion: 0 })?.penalty).toBe(0);
  });
});

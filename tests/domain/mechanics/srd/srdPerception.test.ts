import { describe, expect, it } from 'vitest';
import type { LightLevel } from '../../../../src/domain/board/visibility/lightLevels';
import type { SightSituation, Situation } from '../../../../src/domain/mechanics/PerceptionPolicy';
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

  it('hides with Stealth', () => {
    expect(srdPerception.hidingSkillId).toBe('stealth');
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

describe('srdPerception: search score', () => {
  const plain = { advantage: false, disadvantage: false, penalty: 0 };

  it('is the d20 plus the bonus, whatever its sign', () => {
    expect(srdPerception.searchScore(12, 0, plain)).toBe(12);
    expect(srdPerception.searchScore(12, 4, plain)).toBe(16);
    expect(srdPerception.searchScore(12, -2, plain)).toBe(10);
  });

  it('is 5 more with advantage, 5 less with disadvantage and cancels one against the other', () => {
    expect(srdPerception.searchScore(12, 3, { ...plain, advantage: true })).toBe(20);
    expect(srdPerception.searchScore(12, 3, { ...plain, disadvantage: true })).toBe(10);
    expect(
      srdPerception.searchScore(12, 3, { ...plain, advantage: true, disadvantage: true }),
    ).toBe(15);
  });

  it('adds the penalty', () => {
    expect(srdPerception.searchScore(12, 3, { ...plain, penalty: -4 })).toBe(11);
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

type Hear = (situation: Situation) => ReturnType<typeof srdPerception.hearing>;

const bySense: readonly [string, Hear, readonly string[]][] = [
  ['hearing', (situation) => srdPerception.hearing(situation), ['deafened']],
  ['smell', (situation) => srdPerception.smell(situation), []],
];

describe.each(bySense)('srdPerception: %s', (_name, perceive, own) => {
  const plain = (overrides: Partial<Situation> = {}): Situation => ({
    clearLine: true,
    conditions: [],
    exhaustion: 0,
    ...overrides,
  });

  it('notices with nothing against it along a clear line', () => {
    expect(perceive(plain())).toEqual({ advantage: false, disadvantage: false, penalty: 0 });
  });

  it('has disadvantage, and does not lose it, behind a wall or a closed door', () => {
    expect(perceive(plain({ clearLine: false }))).toEqual({
      advantage: false,
      disadvantage: true,
      penalty: 0,
    });
  });

  it.each(['incapacitated', 'paralyzed', 'petrified', 'stunned', 'unconscious', ...own])(
    'notices nothing when %s, among other conditions',
    (id) => {
      expect(perceive(plain({ conditions: [id] }))).toBeNull();
      expect(
        perceive(plain({ conditions: ['prone', id, 'poisoned'], clearLine: false })),
      ).toBeNull();
    },
  );

  it('has disadvantage when poisoned and takes 2 off for each level of exhaustion', () => {
    expect(perceive(plain({ conditions: ['poisoned'] }))?.disadvantage).toBe(true);
    expect(perceive(plain({ conditions: ['prone', 'frightened'] }))?.disadvantage).toBe(false);
    expect(perceive(plain({ exhaustion: 3 }))?.penalty).toBe(-6);
    expect(perceive(plain({ exhaustion: 0 }))?.penalty).toBe(0);
  });
});

describe('srdPerception: what blinds and what deafens', () => {
  const base: Situation = { clearLine: true, conditions: [], exhaustion: 0 };

  it('does not keep a blinded creature from hearing or smelling, nor a deafened one from seeing or smelling', () => {
    expect(srdPerception.hearing({ ...base, conditions: ['blinded'] })).not.toBeNull();
    expect(srdPerception.smell({ ...base, conditions: ['blinded', 'deafened'] })).not.toBeNull();
    expect(
      srdPerception.sight({ ...base, light: 'bright', conditions: ['deafened'] }),
    ).not.toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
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
});

describe('srdPerception: search score', () => {
  const plain = { advantage: false, disadvantage: false, penalty: 0 };

  it('is the d20 plus the bonus, whatever its sign', () => {
    expect(srdPerception.searchScore(12, 0, plain)).toBe(12);
    expect(srdPerception.searchScore(12, 4, plain)).toBe(16);
    expect(srdPerception.searchScore(12, -2, plain)).toBe(10);
  });
});

describe('srdPerception: sight', () => {
  it('notices in bright light along a clear line with nothing against it', () => {
    expect(notice()).toEqual({ advantage: false, disadvantage: false, penalty: 0 });
  });

  it.each(['blinded'])('notices nothing when %s, among other conditions', (id) => {
    expect(notice({ conditions: [id] })).toBeNull();
    expect(notice({ conditions: ['prone', id, 'poisoned'] })).toBeNull();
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

  it.each(['incapacitated', 'paralyzed', 'petrified', 'stunned', 'unconscious', ...own])(
    'notices nothing when %s, among other conditions',
    (id) => {
      expect(perceive(plain({ conditions: [id] }))).toBeNull();
      expect(
        perceive(plain({ conditions: ['prone', id, 'poisoned'], clearLine: false })),
      ).toBeNull();
    },
  );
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

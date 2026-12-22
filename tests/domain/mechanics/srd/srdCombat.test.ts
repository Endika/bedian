import { describe, expect, it } from 'vitest';
import { deriveStats } from '../../../../src/domain/character/deriveStats';
import { parseDiceSpec } from '../../../../src/domain/dice/parseDiceSpec';
import type {
  CombatState,
  DamageContext,
  Departure,
  InitiativeEntry,
  Reactor,
  Vital,
} from '../../../../src/domain/mechanics/CombatPolicy';
import { srdCombat } from '../../../../src/domain/mechanics/srd/srdCombat';
import { classLevels, feat, makeCharacter, srdProfile } from '../../character/characterFixtures';

const profile = await srdProfile();
const clear: CombatState = { conditions: [], exhaustion: 0, dodging: false };
const having = (...conditions: string[]): CombatState => ({
  ...clear,
  conditions,
});
const near = {
  distanceFeet: 5,
  ranged: false,
  longRange: false,
  hostileAdjacent: false,
};
const far = { ...near, distanceFeet: 30 };

const up: Vital = {
  hitPoints: 10,
  temporaryHitPoints: 0,
  deathSuccesses: 0,
  deathFailures: 0,
  status: 'up',
};
const dying: Vital = { ...up, hitPoints: 0, status: 'dying' };
const hurt: DamageContext = {
  crit: false,
  isCharacter: true,
  maxHitPoints: 20,
};

const entry = (
  id: string,
  initiative: number,
  overrides: Partial<InitiativeEntry> = {},
): InitiativeEntry => ({
  ids: [id],
  initiative,
  modifier: 0,
  side: 'foe',
  tiebreak: 0,
  ...overrides,
});

describe('srdCombat initiative', () => {
  it('rolls one d20 plus the modifier, or the lower of two when surprised', () => {
    expect(srdCombat.initiativeSpec(3, { surprised: false })).toBe('1d20+3');
    expect(srdCombat.initiativeSpec(-2, { surprised: false })).toBe('1d20-2');
    expect(srdCombat.initiativeSpec(0, { surprised: false })).toBe('1d20+0');
    expect(srdCombat.initiativeSpec(3, { surprised: true })).toBe('2d20kl1+3');
    expect(parseDiceSpec('2d20kl1-2').terms).toHaveLength(2);
  });

  it('uses the initiative that the derivation gives, Alert included', () => {
    const alert = makeCharacter({
      classes: [classLevels('fighter', 5)],
      feats: [feat('alert')],
    });
    const plain = makeCharacter({ classes: [classLevels('fighter', 5)] });
    const gain = deriveStats(alert, profile).initiative - deriveStats(plain, profile).initiative;
    expect(gain).toBe(3);
    expect(
      srdCombat.initiativeSpec(deriveStats(alert, profile).initiative, {
        surprised: true,
      }),
    ).toBe(`2d20kl1+${deriveStats(alert, profile).initiative}`);
  });

  it('puts the highest initiative first', () => {
    const ordered = srdCombat.order([entry('a', 8), entry('b', 20), entry('c', 14)]);
    expect(ordered.map(({ ids }) => ids[0])).toEqual(['b', 'c', 'a']);
  });

  it('breaks a tie by the higher modifier, then the party over the foes, then the drawn number', () => {
    const ordered = srdCombat.order([
      entry('draw-low', 10, { tiebreak: 1 }),
      entry('foe', 10, { modifier: 2 }),
      entry('draw-high', 10, { tiebreak: 9 }),
      entry('party', 10, { modifier: 2, side: 'party' }),
      entry('quick', 10, { modifier: 4 }),
    ]);
    expect(ordered.map(({ ids }) => ids[0])).toEqual([
      'quick',
      'party',
      'foe',
      'draw-high',
      'draw-low',
    ]);
  });

  it('keeps identical creatures together in one slot', () => {
    const ordered = srdCombat.order([
      entry('wolf-1', 12, { ids: ['wolf-1', 'wolf-2', 'wolf-3'] }),
      entry('hero', 15, { side: 'party' }),
    ]);
    expect(ordered.map(({ ids }) => ids)).toEqual([['hero'], ['wolf-1', 'wolf-2', 'wolf-3']]);
  });
});

describe('srdCombat allowance', () => {
  const walker = { speedFeet: 30, attacksPerAction: 2 };

  it('gives the whole speed, a Dash of the same, and the attacks', () => {
    expect(srdCombat.allowance(walker, clear)).toEqual({
      movementFeet: 30,
      dashFeet: 30,
      standUpFeet: 0,
      attacksPerAction: 2,
      canAct: true,
      canReact: true,
    });
  });

  it('takes 5 feet for each level of exhaustion, down to nothing', () => {
    expect(srdCombat.allowance(walker, { ...clear, exhaustion: 2 }).movementFeet).toBe(20);
    expect(srdCombat.allowance(walker, { ...clear, exhaustion: 2 }).dashFeet).toBe(20);
    expect(srdCombat.allowance(walker, { ...clear, exhaustion: 6 }).movementFeet).toBe(0);
    expect(srdCombat.allowance(walker, { ...clear, exhaustion: 7 }).movementFeet).toBe(0);
  });

  it('stops a grappled or restrained creature in its place', () => {
    for (const condition of ['grappled', 'restrained']) {
      const allowance = srdCombat.allowance(walker, having(condition));
      expect(allowance.movementFeet).toBe(0);
      expect(allowance.dashFeet).toBe(0);
    }
  });

  it('charges half of the speed to stand up from prone, rounding down', () => {
    expect(srdCombat.allowance(walker, having('prone')).standUpFeet).toBe(15);
    expect(srdCombat.allowance({ ...walker, speedFeet: 25 }, having('prone')).standUpFeet).toBe(12);
    expect(srdCombat.allowance(walker, { ...having('prone'), exhaustion: 2 }).standUpFeet).toBe(10);
  });

  it('takes the action and the reaction from the incapacitated and what implies it', () => {
    for (const condition of ['incapacitated', 'stunned', 'paralyzed', 'unconscious', 'petrified']) {
      const allowance = srdCombat.allowance(walker, having(condition));
      expect(allowance).toMatchObject({
        canAct: false,
        canReact: false,
        attacksPerAction: 0,
      });
    }
    for (const condition of ['blinded', 'poisoned', 'frightened', 'prone', 'grappled']) {
      expect(srdCombat.allowance(walker, having(condition)).canAct).toBe(true);
    }
  });
});

describe('srdCombat attacks', () => {
  const mode = (attacker: CombatState, target: CombatState, situation = near) =>
    srdCombat.attackMode(attacker, target, situation).mode;

  it('is a normal attack when nothing matters', () => {
    expect(srdCombat.attackMode(clear, clear, near)).toEqual({
      mode: 'normal',
      autoCrit: false,
      penalty: 0,
    });
  });

  it('has disadvantage when the attacker is hampered', () => {
    for (const condition of ['blinded', 'poisoned', 'frightened', 'restrained', 'prone']) {
      expect(mode(having(condition), clear)).toBe('disadvantage');
    }
    for (const condition of ['grappled', 'deafened', 'charmed', 'stunned']) {
      expect(mode(having(condition), clear)).toBe('normal');
    }
  });

  it('has advantage against a target that is exposed', () => {
    for (const condition of [
      'blinded',
      'restrained',
      'paralyzed',
      'stunned',
      'unconscious',
      'petrified',
    ]) {
      expect(mode(clear, having(condition))).toBe('advantage');
    }
    for (const condition of ['grappled', 'poisoned', 'frightened', 'deafened', 'charmed']) {
      expect(mode(clear, having(condition))).toBe('normal');
    }
  });

  it('treats invisible attackers and targets in opposite ways', () => {
    expect(mode(having('invisible'), clear)).toBe('advantage');
    expect(mode(clear, having('invisible'))).toBe('disadvantage');
  });

  it('gives advantage against a prone target within 5 feet and disadvantage from afar', () => {
    expect(mode(clear, having('prone'), near)).toBe('advantage');
    expect(mode(clear, having('prone'), far)).toBe('disadvantage');
  });

  it('counts 5 feet as within reach and 6 as not', () => {
    const justOut = { ...near, distanceFeet: 6 };
    expect(mode(clear, having('prone'), justOut)).toBe('disadvantage');
    expect(srdCombat.attackMode(clear, having('paralyzed'), justOut).autoCrit).toBe(false);
  });

  it('gives disadvantage against a target that dodges', () => {
    expect(mode(clear, { ...clear, dodging: true })).toBe('disadvantage');
  });

  it('forgets the dodge of a target that cannot act or cannot move', () => {
    for (const condition of ['incapacitated', 'grappled']) {
      expect(mode(clear, { ...having(condition), dodging: true })).toBe('normal');
    }
  });

  it('gives disadvantage at long range and for a ranged attack with a hostile next to the attacker', () => {
    expect(mode(clear, clear, { ...far, ranged: true, longRange: true })).toBe('disadvantage');
    expect(mode(clear, clear, { ...far, longRange: true })).toBe('disadvantage');
    expect(mode(clear, clear, { ...far, ranged: true, hostileAdjacent: true })).toBe(
      'disadvantage',
    );
    expect(mode(clear, clear, { ...far, ranged: true })).toBe('normal');
    expect(mode(clear, clear, { ...far, hostileAdjacent: true })).toBe('normal');
  });

  it('cancels advantage and disadvantage against each other, however many there are', () => {
    expect(mode(having('blinded'), having('paralyzed'))).toBe('normal');
    expect(mode(having('poisoned', 'prone'), having('stunned', 'invisible'))).toBe('normal');
    expect(mode(having('invisible'), having('blinded', 'restrained'))).toBe('advantage');
  });

  it('always hits hard a paralyzed or unconscious target within 5 feet', () => {
    expect(srdCombat.attackMode(clear, having('paralyzed'), near).autoCrit).toBe(true);
    expect(srdCombat.attackMode(clear, having('unconscious'), near)).toMatchObject({
      autoCrit: true,
      mode: 'advantage',
    });
    expect(srdCombat.attackMode(clear, having('paralyzed'), far).autoCrit).toBe(false);
    for (const condition of ['stunned', 'petrified', 'blinded', 'restrained']) {
      expect(srdCombat.attackMode(clear, having(condition), near).autoCrit).toBe(false);
    }
  });

  it('takes 2 from the attack roll for each level of exhaustion of the attacker only', () => {
    expect(srdCombat.attackMode({ ...clear, exhaustion: 3 }, clear, near).penalty).toBe(-6);
    expect(srdCombat.attackMode(clear, { ...clear, exhaustion: 3 }, near).penalty).toBe(0);
  });

  it('decides the outcome from the natural die and the armor class', () => {
    expect(srdCombat.attackOutcome(20, 3, 25, false)).toBe('critical');
    expect(srdCombat.attackOutcome(1, 30, 5, true)).toBe('miss');
    expect(srdCombat.attackOutcome(19, 25, 25, false)).toBe('hit');
    expect(srdCombat.attackOutcome(19, 24, 25, false)).toBe('miss');
    expect(srdCombat.attackOutcome(19, 25, 25, true)).toBe('critical');
    expect(srdCombat.attackOutcome(2, 10, 10, false)).toBe('hit');
  });
});

describe('srdCombat saving throws', () => {
  it('fails Strength and Dexterity by itself for the paralyzed, stunned, unconscious and petrified', () => {
    for (const condition of ['paralyzed', 'stunned', 'unconscious', 'petrified']) {
      for (const abilityId of ['str', 'dex'] as const) {
        expect(srdCombat.saveMode(having(condition), abilityId).autoFail).toBe(true);
      }
      for (const abilityId of ['con', 'int', 'wis', 'cha'] as const) {
        expect(srdCombat.saveMode(having(condition), abilityId).autoFail).toBe(false);
      }
    }
    for (const condition of ['restrained', 'blinded', 'incapacitated', 'prone']) {
      expect(srdCombat.saveMode(having(condition), 'dex').autoFail).toBe(false);
    }
  });

  it('takes 2 for each level of exhaustion', () => {
    expect(srdCombat.saveMode({ ...clear, exhaustion: 4 }, 'wis')).toEqual({
      mode: 'normal',
      autoFail: false,
      penalty: -8,
    });
    expect(srdCombat.saveMode(clear, 'wis')).toEqual({
      mode: 'normal',
      autoFail: false,
      penalty: 0,
    });
  });

  it('is better for who dodges and worse for who is restrained, with dexterity only', () => {
    const dodging = { ...clear, dodging: true };
    expect(srdCombat.saveMode(dodging, 'dex').mode).toBe('advantage');
    expect(srdCombat.saveMode(dodging, 'str').mode).toBe('normal');
    expect(srdCombat.saveMode(having('restrained'), 'dex').mode).toBe('disadvantage');
    expect(srdCombat.saveMode(having('restrained'), 'con').mode).toBe('normal');
    expect(srdCombat.saveMode(having('grappled'), 'dex').mode).toBe('normal');
    expect(srdCombat.saveMode({ ...having('restrained'), dodging: true }, 'dex').mode).toBe(
      'disadvantage',
    );
    expect(srdCombat.saveMode({ ...having('grappled'), dodging: true }, 'dex').mode).toBe('normal');
  });

  it('is better for who has something for that ability, and even with what makes it worse', () => {
    const lucky = { ...clear, saveAdvantages: ['wis', 'dex'] };
    expect(srdCombat.saveMode(lucky, 'wis').mode).toBe('advantage');
    expect(srdCombat.saveMode(lucky, 'con').mode).toBe('normal');
    expect(srdCombat.saveMode({ ...lucky, conditions: ['restrained'] }, 'dex').mode).toBe('normal');
  });

  it('passes by meeting the difficulty class and never when it fails by itself', () => {
    expect(srdCombat.savePasses(13, 13, { mode: 'normal', autoFail: false, penalty: 0 })).toBe(
      true,
    );
    expect(srdCombat.savePasses(12, 13, { mode: 'normal', autoFail: false, penalty: 0 })).toBe(
      false,
    );
    expect(srdCombat.savePasses(30, 13, { mode: 'normal', autoFail: true, penalty: 0 })).toBe(
      false,
    );
  });
});

describe('srdCombat damage types', () => {
  const none = { immunities: [], resistances: [], vulnerabilities: [] };

  it('knows the damage types of the profile', () => {
    expect(profile.damageTypes.map(({ id }) => id)).toContain('fire');
  });

  it('applies immunity, resistance and vulnerability', () => {
    expect(srdCombat.afterDefences(9, 'fire', none)).toBe(9);
    expect(srdCombat.afterDefences(9, 'fire', { ...none, immunities: ['fire'] })).toBe(0);
    expect(srdCombat.afterDefences(9, 'fire', { ...none, resistances: ['fire'] })).toBe(4);
    expect(
      srdCombat.afterDefences(9, 'fire', {
        ...none,
        vulnerabilities: ['fire'],
      }),
    ).toBe(18);
    expect(srdCombat.afterDefences(9, 'cold', { ...none, resistances: ['fire'] })).toBe(9);
  });

  it('applies resistance before vulnerability and immunity before both', () => {
    const both = {
      immunities: [],
      resistances: ['fire'],
      vulnerabilities: ['fire'],
    };
    expect(srdCombat.afterDefences(9, 'fire', both)).toBe(8);
    expect(srdCombat.afterDefences(9, 'fire', { ...both, immunities: ['fire'] })).toBe(0);
  });
});

describe('srdCombat hit points', () => {
  it('lowers the hit points of a creature that stays up', () => {
    expect(srdCombat.onDamage(up, 4, hurt)).toEqual({ ...up, hitPoints: 6 });
  });

  it('ignores damage of nothing and any damage to the dead', () => {
    expect(srdCombat.onDamage(up, 0, hurt)).toBe(up);
    expect(srdCombat.onDamage(up, -3, hurt)).toBe(up);
    const dead: Vital = { ...dying, deathFailures: 3, status: 'dead' };
    expect(srdCombat.onDamage(dead, 5, hurt)).toBe(dead);
  });

  it('spends the temporary hit points first and stops there when they are enough', () => {
    const shielded = { ...up, temporaryHitPoints: 5 };
    expect(srdCombat.onDamage(shielded, 3, hurt)).toEqual({
      ...up,
      temporaryHitPoints: 2,
    });
    expect(srdCombat.onDamage(shielded, 5, hurt)).toEqual({
      ...up,
      temporaryHitPoints: 0,
    });
    expect(srdCombat.onDamage(shielded, 8, hurt)).toEqual({
      ...up,
      hitPoints: 7,
    });
  });

  it('leaves a character at 0 dying with the saves clear', () => {
    const marked: Vital = { ...up, deathSuccesses: 2, deathFailures: 2 };
    expect(srdCombat.onDamage(marked, 10, hurt)).toEqual({
      ...dying,
      status: 'dying',
    });
    expect(srdCombat.onDamage(up, 15, hurt)).toEqual(dying);
  });

  it('leaves a creature that is not a character fallen', () => {
    expect(srdCombat.onDamage(up, 12, { ...hurt, isCharacter: false })).toEqual({
      ...up,
      hitPoints: 0,
      status: 'down',
    });
    const fallen: Vital = { ...up, hitPoints: 0, status: 'down' };
    expect(srdCombat.onDamage(fallen, 3, { ...hurt, isCharacter: false })).toEqual(fallen);
  });

  it('kills at once when what is left over reaches the maximum', () => {
    const dead = { ...up, hitPoints: 0, status: 'dead' };
    expect(srdCombat.onDamage(up, 30, hurt)).toEqual(dead);
    expect(srdCombat.onDamage(up, 29, hurt)).toEqual(dying);
    expect(srdCombat.onDamage(up, 30, { ...hurt, isCharacter: false })).toEqual(dead);
    expect(srdCombat.onDamage({ ...up, temporaryHitPoints: 5 }, 35, hurt)).toEqual(dead);
    expect(srdCombat.onDamage({ ...up, temporaryHitPoints: 5 }, 34, hurt)).toEqual({
      ...dying,
      status: 'dying',
    });
    expect(srdCombat.onDamage(dying, 20, hurt).status).toBe('dead');
    expect(srdCombat.onDamage(dying, 19, hurt).status).toBe('dying');
  });

  it('counts a failed death save for damage taken at 0, two for a critical hit', () => {
    expect(srdCombat.onDamage(dying, 3, hurt)).toEqual({
      ...dying,
      deathFailures: 1,
    });
    expect(srdCombat.onDamage(dying, 3, { ...hurt, crit: true })).toEqual({
      ...dying,
      deathFailures: 2,
    });
    const twice = { ...dying, deathFailures: 2 };
    expect(srdCombat.onDamage(twice, 3, hurt)).toEqual({
      ...dying,
      deathFailures: 3,
      status: 'dead',
    });
    expect(
      srdCombat.onDamage({ ...dying, deathFailures: 1 }, 3, {
        ...hurt,
        crit: true,
      }),
    ).toEqual({
      ...dying,
      deathFailures: 3,
      status: 'dead',
    });
    expect(srdCombat.onDamage(twice, 3, { ...hurt, crit: true }).deathFailures).toBe(3);
  });

  it('does not count a death save for damage that the temporary hit points took', () => {
    const shielded = { ...dying, temporaryHitPoints: 4 };
    expect(srdCombat.onDamage(shielded, 4, hurt)).toEqual({ ...dying });
    expect(srdCombat.onDamage(shielded, 5, hurt)).toEqual({
      ...dying,
      deathFailures: 1,
    });
  });

  it('makes a stable creature dying again when it is hurt, with its successes gone', () => {
    const stable: Vital = { ...dying, deathSuccesses: 3, status: 'stable' };
    expect(srdCombat.onDamage(stable, 2, hurt)).toEqual({
      ...dying,
      deathFailures: 1,
    });
    const marked: Vital = { ...dying, deathSuccesses: 2 };
    expect(srdCombat.onDamage(marked, 2, hurt)).toEqual({
      ...dying,
      deathSuccesses: 2,
      deathFailures: 1,
    });
  });

  it('counts the death saves: 10 or more is a success and less a failure', () => {
    expect(srdCombat.deathSave(dying, 10, 10)).toEqual({
      ...dying,
      deathSuccesses: 1,
    });
    expect(srdCombat.deathSave(dying, 9, 9)).toEqual({
      ...dying,
      deathFailures: 1,
    });
    expect(srdCombat.deathSave(dying, 12, 2)).toEqual({
      ...dying,
      deathSuccesses: 1,
    });
    expect(srdCombat.deathSave(dying, 5, 7)).toEqual({
      ...dying,
      deathFailures: 1,
    });
  });

  it('makes a natural 1 two failures even with a high total', () => {
    expect(srdCombat.deathSave(dying, 14, 1)).toEqual({
      ...dying,
      deathFailures: 2,
    });
    expect(srdCombat.deathSave({ ...dying, deathFailures: 1 }, 14, 1)).toEqual({
      ...dying,
      deathFailures: 3,
      status: 'dead',
    });
  });

  it('brings a natural 20 back up with 1 hit point and the saves clear', () => {
    const marked: Vital = { ...dying, deathSuccesses: 2, deathFailures: 2 };
    expect(srdCombat.deathSave(marked, 1, 20)).toEqual({ ...up, hitPoints: 1 });
  });

  it('stabilizes after three successes and kills after three failures', () => {
    const two = { ...dying, deathSuccesses: 2 };
    expect(srdCombat.deathSave(two, 11, 11)).toEqual({
      ...dying,
      deathSuccesses: 3,
      status: 'stable',
    });
    expect(srdCombat.deathSave({ ...dying, deathFailures: 2 }, 3, 3)).toEqual({
      ...dying,
      deathFailures: 3,
      status: 'dead',
    });
    expect(
      srdCombat.deathSave({ ...dying, deathFailures: 2, deathSuccesses: 2 }, 3, 3).status,
    ).toBe('dead');
  });

  it('rolls no death saves unless it is dying', () => {
    const stable: Vital = { ...dying, status: 'stable' };
    for (const vital of [up, stable, { ...dying, status: 'down' as const }]) {
      expect(srdCombat.deathSave(vital, 20, 20)).toBe(vital);
    }
  });

  it('heals up to the maximum', () => {
    expect(srdCombat.onHeal(up, 4, 20)).toEqual({ ...up, hitPoints: 14 });
    expect(srdCombat.onHeal(up, 40, 20)).toEqual({ ...up, hitPoints: 20 });
    expect(srdCombat.onHeal(up, 10, 20)).toEqual({ ...up, hitPoints: 20 });
    expect(srdCombat.onHeal({ ...up, temporaryHitPoints: 3 }, 2, 20).temporaryHitPoints).toBe(3);
  });

  it('wakes a creature at 0 and clears its saves, even a fallen one', () => {
    const marked: Vital = { ...dying, deathSuccesses: 1, deathFailures: 2 };
    expect(srdCombat.onHeal(marked, 5, 20)).toEqual({ ...up, hitPoints: 5 });
    expect(srdCombat.onHeal({ ...dying, status: 'stable', deathSuccesses: 3 }, 1, 20)).toEqual({
      ...up,
      hitPoints: 1,
    });
    expect(srdCombat.onHeal({ ...dying, status: 'down' }, 7, 20)).toEqual({
      ...up,
      hitPoints: 7,
    });
  });

  it('does not heal by nothing or the dead', () => {
    expect(srdCombat.onHeal(dying, 0, 20)).toBe(dying);
    expect(srdCombat.onHeal(up, -2, 20)).toBe(up);
    const dead: Vital = { ...dying, deathFailures: 3, status: 'dead' };
    expect(srdCombat.onHeal(dead, 9, 20)).toBe(dead);
  });
});

describe('srdCombat provokes', () => {
  const walkerAllowance = srdCombat.allowance({ speedFeet: 30, attacksPerAction: 1 }, clear);
  const reactor: Reactor = {
    reachFeet: 5,
    allowance: walkerAllowance,
    reactionUsed: false,
    holding: false,
    seesMover: true,
  };
  const leaving: Departure = { feetBefore: 5, feetAfter: 10, disengaged: false, walking: true };

  it('is provoked by leaving the reach of the first melee attack', () => {
    expect(srdCombat.provokes(leaving, reactor)).toBe(true);
    expect(srdCombat.provokes({ ...leaving, feetBefore: 0, feetAfter: 15 }, reactor)).toBe(true);
    expect(srdCombat.provokes(leaving, { ...reactor, reachFeet: 10 })).toBe(false);
    expect(srdCombat.provokes({ ...leaving, feetAfter: 15 }, { ...reactor, reachFeet: 10 })).toBe(
      true,
    );
  });

  it('is not provoked by moving inside the reach, nor from outside it, nor by staying at its edge', () => {
    expect(srdCombat.provokes({ ...leaving, feetBefore: 0, feetAfter: 5 }, reactor)).toBe(false);
    expect(srdCombat.provokes({ ...leaving, feetBefore: 10, feetAfter: 15 }, reactor)).toBe(false);
    expect(srdCombat.provokes({ ...leaving, feetBefore: 10, feetAfter: 5 }, reactor)).toBe(false);
  });

  it('is not provoked by a creature that disengaged or is not walking', () => {
    expect(srdCombat.provokes({ ...leaving, disengaged: true }, reactor)).toBe(false);
    expect(srdCombat.provokes({ ...leaving, walking: false }, reactor)).toBe(false);
  });

  it('needs a melee attack, a reaction that is free and not held, the ability to act and to see', () => {
    expect(srdCombat.provokes(leaving, { ...reactor, reachFeet: null })).toBe(false);
    expect(
      srdCombat.provokes(
        { ...leaving, feetBefore: 0, feetAfter: 5 },
        { ...reactor, reachFeet: null },
      ),
    ).toBe(false);
    expect(srdCombat.provokes(leaving, { ...reactor, reactionUsed: true })).toBe(false);
    expect(srdCombat.provokes(leaving, { ...reactor, holding: true })).toBe(false);
    expect(srdCombat.provokes(leaving, { ...reactor, seesMover: false })).toBe(false);
    const stunned = srdCombat.allowance({ speedFeet: 30, attacksPerAction: 1 }, having('stunned'));
    expect(srdCombat.provokes(leaving, { ...reactor, allowance: stunned })).toBe(false);
    expect(
      srdCombat.provokes(leaving, { ...reactor, allowance: { ...walkerAllowance, canAct: false } }),
    ).toBe(false);
    expect(
      srdCombat.provokes(leaving, {
        ...reactor,
        allowance: { ...walkerAllowance, canReact: false },
      }),
    ).toBe(false);
  });
});

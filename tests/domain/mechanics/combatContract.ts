import { describe, expect, it } from 'vitest';
import { parseDiceSpec } from '../../../src/domain/dice/parseDiceSpec';
import type {
  CombatPolicy,
  CombatState,
  InitiativeEntry,
  Vital,
} from '../../../src/domain/mechanics/CombatPolicy';
import type { RuleProfile } from '../../../src/domain/rules/RuleProfile';
import { deepFreeze } from './contractHelpers';

const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const;
const MAX_HIT_POINTS = 20;

const standing: Vital = {
  hitPoints: 12,
  temporaryHitPoints: 3,
  deathSuccesses: 0,
  deathFailures: 0,
  status: 'up',
};
const dying: Vital = {
  ...standing,
  hitPoints: 0,
  temporaryHitPoints: 0,
  status: 'dying',
};
const stable: Vital = { ...dying, deathSuccesses: 3, status: 'stable' };
const fallen: Vital = { ...dying, status: 'down' };
const dead: Vital = { ...dying, deathFailures: 3, status: 'dead' };
const vitals = [standing, dying, stable, fallen, dead];

const clear: CombatState = { conditions: [], exhaustion: 0, dodging: false };

/** What any combat policy must satisfy, whatever rules it implements. */
export function describeCombatPolicy(
  name: string,
  policy: CombatPolicy,
  profile: RuleProfile,
): void {
  const states: CombatState[] = [
    clear,
    { ...clear, dodging: true },
    { ...clear, exhaustion: 3 },
    ...profile.conditions.map(({ id }) => ({ ...clear, conditions: [id] })),
  ];
  const situations = [5, 30].flatMap((distanceFeet) =>
    [true, false].flatMap((ranged) =>
      [true, false].flatMap((longRange) =>
        [true, false].map((hostileAdjacent) => ({
          distanceFeet,
          ranged,
          longRange,
          hostileAdjacent,
        })),
      ),
    ),
  );

  describe(`${name} fulfils the combat contract`, () => {
    it('writes initiative as dice that parse, rolling twice when surprised', () => {
      for (const modifier of [-3, 0, 5]) {
        const plain = parseDiceSpec(policy.initiativeSpec(modifier, { surprised: false }));
        const surprised = parseDiceSpec(policy.initiativeSpec(modifier, { surprised: true }));
        expect(plain.terms[0]).toMatchObject({
          kind: 'dice',
          count: 1,
          sides: 20,
          keep: null,
        });
        expect(surprised.terms[0]).toMatchObject({
          kind: 'dice',
          count: 2,
          sides: 20,
          keep: { mode: 'low', count: 1 },
        });
        expect(plain.terms[1]).toEqual(surprised.terms[1]);
      }
    });

    it('orders from the highest initiative to the lowest and keeps every slot', () => {
      const entries: InitiativeEntry[] = [3, 17, 9, 17, 1].map((initiative, index) => ({
        ids: [`c${index}`],
        initiative,
        modifier: index,
        side: index % 2 === 0 ? 'party' : 'foe',
        tiebreak: index,
      }));
      const ordered = policy.order(entries);
      expect(ordered).toHaveLength(entries.length);
      expect(ordered.map(({ initiative }) => initiative)).toEqual([17, 17, 9, 3, 1]);
      expect(ordered).toEqual(expect.arrayContaining(entries));
    });

    it('does not reorder its input and is deterministic', () => {
      const entries = deepFreeze<InitiativeEntry[]>([
        { ids: ['a'], initiative: 4, modifier: 0, side: 'foe', tiebreak: 1 },
        { ids: ['b'], initiative: 4, modifier: 0, side: 'foe', tiebreak: 2 },
        { ids: ['c'], initiative: 9, modifier: 0, side: 'party', tiebreak: 3 },
      ]);
      expect(policy.order(entries)).toEqual(policy.order(entries));
      expect(entries.map(({ ids }) => ids[0])).toEqual(['a', 'b', 'c']);
    });

    it('never gives a turn less than nothing, and a creature that cannot act no attacks', () => {
      for (const state of states) {
        const allowance = policy.allowance({ speedFeet: 30, attacksPerAction: 2 }, state);
        expect(allowance.movementFeet).toBeGreaterThanOrEqual(0);
        expect(allowance.movementFeet).toBeLessThanOrEqual(30);
        expect(allowance.dashFeet).toBeGreaterThanOrEqual(0);
        expect(allowance.standUpFeet).toBeLessThanOrEqual(allowance.movementFeet);
        if (!allowance.canAct) expect(allowance.attacksPerAction).toBe(0);
        else expect(allowance.attacksPerAction).toBe(2);
      }
    });

    it('never lets a step that stays inside the reach, or outside it, provoke', () => {
      for (const state of states) {
        const allowance = policy.allowance({ speedFeet: 30, attacksPerAction: 1 }, state);
        const reactor = {
          reachFeet: 5,
          allowance,
          reactionUsed: false,
          surged: false,
          marks: [],
          holding: false,
          seesMover: true,
        };
        const step = { disengaged: false, walking: true };
        expect(policy.provokes({ ...step, feetBefore: 0, feetAfter: 5 }, reactor)).toBe(false);
        expect(policy.provokes({ ...step, feetBefore: 10, feetAfter: 30 }, reactor)).toBe(false);
      }
    });

    it('gives a mode and a penalty that is never positive for every attack', () => {
      for (const attacker of states) {
        for (const target of states) {
          for (const situation of situations) {
            const { mode, autoCrit, penalty } = policy.attackMode(attacker, target, situation);
            expect(['advantage', 'disadvantage', 'normal']).toContain(mode);
            expect(typeof autoCrit).toBe('boolean');
            expect(penalty).toBeLessThanOrEqual(0);
          }
        }
      }
    });

    it('lets a natural 20 hit as a critical hit and a natural 1 miss', () => {
      expect(policy.attackOutcome(20, 1, 99, false)).toBe('critical');
      expect(policy.attackOutcome(1, 99, 1, false)).toBe('miss');
      expect(policy.attackOutcome(1, 99, 1, true)).toBe('miss');
    });

    it('hits when the total meets the armor class, and only then', () => {
      expect(policy.attackOutcome(10, 15, 15, false)).toBe('hit');
      expect(policy.attackOutcome(10, 14, 15, false)).toBe('miss');
    });

    it('makes a hit a critical hit when the attack always crits', () => {
      expect(policy.attackOutcome(10, 15, 15, true)).toBe('critical');
      expect(policy.attackOutcome(10, 14, 15, true)).toBe('miss');
    });

    it('lets a saving throw pass by meeting the difficulty class unless it fails by itself', () => {
      for (const state of states) {
        for (const abilityId of ABILITIES) {
          const mode = policy.saveMode(state, abilityId);
          expect(mode.penalty).toBeLessThanOrEqual(0);
          expect(policy.savePasses(99, 10, mode)).toBe(!mode.autoFail);
          expect(policy.savePasses(9, 10, mode)).toBe(false);
        }
      }
      expect(policy.savePasses(10, 10, { mode: 'normal', autoFail: false, penalty: 0 })).toBe(true);
    });

    it('never raises the damage of a type that the creature is immune to', () => {
      const none = { immunities: [], resistances: [], vulnerabilities: [] };
      for (const { id } of profile.damageTypes) {
        expect(policy.afterDefences(9, id, none)).toBe(9);
        expect(policy.afterDefences(9, id, { ...none, immunities: [id] })).toBe(0);
        expect(policy.afterDefences(9, id, { ...none, resistances: [id] })).toBeLessThan(9);
        expect(policy.afterDefences(9, id, { ...none, vulnerabilities: [id] })).toBeGreaterThan(9);
      }
    });

    it('keeps the dead dead, whatever happens to them', () => {
      const context = {
        crit: true,
        isCharacter: true,
        maxHitPoints: MAX_HIT_POINTS,
      };
      expect(policy.onDamage(dead, 5, context)).toEqual(dead);
      expect(policy.deathSave(dead, 20, 20)).toEqual(dead);
      expect(policy.onHeal(dead, 5, MAX_HIT_POINTS)).toEqual(dead);
    });

    it('keeps hit points between 0 and the maximum, and the saves between 0 and 3', () => {
      for (const vital of vitals) {
        for (const crit of [true, false]) {
          for (const isCharacter of [true, false]) {
            for (const amount of [0, 1, 7, 12, 15, 40]) {
              const after = policy.onDamage(deepFreeze({ ...vital }), amount, {
                crit,
                isCharacter,
                maxHitPoints: MAX_HIT_POINTS,
              });
              expect(after.hitPoints).toBeGreaterThanOrEqual(0);
              expect(after.temporaryHitPoints).toBeGreaterThanOrEqual(0);
              expect(after.deathFailures).toBeLessThanOrEqual(3);
              expect(after.deathSuccesses).toBeLessThanOrEqual(3);
            }
          }
        }
        for (const amount of [0, 1, 40]) {
          const healed = policy.onHeal(deepFreeze({ ...vital }), amount, MAX_HIT_POINTS);
          expect(healed.hitPoints).toBeLessThanOrEqual(MAX_HIT_POINTS);
        }
        for (const natural of [1, 2, 10, 19, 20]) {
          const after = policy.deathSave(deepFreeze({ ...vital }), natural, natural);
          expect(after.deathFailures).toBeLessThanOrEqual(3);
          expect(after.deathSuccesses).toBeLessThanOrEqual(3);
        }
      }
    });

    it('takes the temporary hit points before the hit points', () => {
      const after = policy.onDamage(standing, 2, {
        crit: false,
        isCharacter: true,
        maxHitPoints: MAX_HIT_POINTS,
      });
      expect(after.hitPoints).toBe(standing.hitPoints);
      expect(after.temporaryHitPoints).toBe(1);
    });

    it('leaves a vital that is not hurt or healed as it was', () => {
      const context = {
        crit: false,
        isCharacter: true,
        maxHitPoints: MAX_HIT_POINTS,
      };
      expect(policy.onDamage(standing, 0, context)).toEqual(standing);
      expect(policy.onHeal(standing, 0, MAX_HIT_POINTS)).toEqual(standing);
      expect(policy.deathSave(standing, 20, 20)).toEqual(standing);
    });
  });
}

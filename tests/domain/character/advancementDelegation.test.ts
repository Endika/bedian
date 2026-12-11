import { describe, expect, it } from 'vitest';
import type {
  LevelUpChoice,
  LevelUpOptions,
  LevelUpResult,
} from '../../../src/domain/character/Advancement';
import { validateCreation } from '../../../src/domain/character/creation';
import { applyLevelUp, levelUpOptions, rollHitPoints } from '../../../src/domain/character/levelUp';
import type { ValidationIssue } from '../../../src/domain/character/ValidationIssue';
import type { AdvancementPolicy } from '../../../src/domain/mechanics/AdvancementPolicy';
import { MechanicsRegistry } from '../../../src/domain/mechanics/MechanicsRegistry';
import { srdAdvancement } from '../../../src/domain/mechanics/srd/srdAdvancement';
import { srdDerivation } from '../../../src/domain/mechanics/srd/srdDerivation';
import { srdSheetLayout } from '../../../src/domain/mechanics/srd/srdSheetLayout';
import { seededRng } from '../../../src/domain/shared/seededRng';
import { sequenceRng } from '../../fakes/sequenceRng';
import { srdProfile } from './characterFixtures';
import { fighterCharacter } from './creationFixtures';
import { fighterAt, plainChoice } from './levelUpFixtures';

const profile = await srdProfile();

const issues: ValidationIssue[] = [{ code: 'not-level-one', subject: 'marker', severity: 'error' }];
const options = { totalLevel: 42 } as LevelUpOptions;
const result = { ok: false, issues } as LevelUpResult;

const calls: unknown[][] = [];
const advancement: AdvancementPolicy = {
  ...srdAdvancement,
  validateCreation: (...args) => {
    calls.push(['validateCreation', ...args]);
    return issues;
  },
  levelUpOptions: (...args) => {
    calls.push(['levelUpOptions', ...args]);
    return options;
  },
  applyLevelUp: (...args) => {
    calls.push(['applyLevelUp', ...args]);
    return result;
  },
};
const registry = new MechanicsRegistry(
  new Map([['srd-5.2', { derivation: srdDerivation, advancement, sheet: srdSheetLayout }]]),
);

describe('the advancement functions', () => {
  it('delegate to the policy that the registry holds for the profile', () => {
    const draft = fighterCharacter();
    const character = fighterAt(1, 300);
    const choice: LevelUpChoice = plainChoice('fighter');
    calls.length = 0;
    expect(validateCreation(draft, profile, registry)).toBe(issues);
    expect(levelUpOptions(character, profile, registry)).toBe(options);
    expect(applyLevelUp(character, choice, profile, registry)).toBe(result);
    expect(calls).toStrictEqual([
      ['validateCreation', draft, profile],
      ['levelUpOptions', character, profile],
      ['applyLevelUp', character, choice, profile],
    ]);
  });

  it('use the SRD mechanics by default', () => {
    expect(
      validateCreation(fighterCharacter(), profile).filter(({ severity }) => severity === 'error'),
    ).toStrictEqual([]);
    expect(levelUpOptions(fighterAt(1, 300), profile).blocked).toBeNull();
    expect(applyLevelUp(fighterAt(1, 300), plainChoice('fighter'), profile).ok).toBe(true);
  });
});

describe('rollHitPoints', () => {
  it('throws the hit die from one up to its sides', () => {
    const rng = sequenceRng([7]);
    expect(rollHitPoints(10, rng)).toStrictEqual({ kind: 'roll', value: 7 });
    expect(rng.asked).toStrictEqual([[1, 10]]);
  });

  it('repeats with the same seed', () => {
    expect(rollHitPoints(8, seededRng(3))).toStrictEqual(rollHitPoints(8, seededRng(3)));
  });
});

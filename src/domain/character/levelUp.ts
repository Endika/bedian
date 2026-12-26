import { type MechanicsRegistry, standardMechanics } from '../mechanics/MechanicsRegistry';
import type { RuleProfile } from '../rules/RuleProfile';
import type { Rng } from '../shared/Rng';
import type { HitPointChoice, LevelUpChoice, LevelUpOptions, LevelUpResult } from './Advancement';
import type { Character } from './Character';

export function levelUpOptions(
  character: Character,
  profile: RuleProfile,
  mechanics: MechanicsRegistry = standardMechanics,
): LevelUpOptions {
  return mechanics.forProfile(profile).advancement.levelUpOptions(character, profile);
}

export function applyLevelUp(
  character: Character,
  choice: LevelUpChoice,
  profile: RuleProfile,
  mechanics: MechanicsRegistry = standardMechanics,
): LevelUpResult {
  return mechanics.forProfile(profile).advancement.applyLevelUp(character, choice, profile);
}

export function rollHitPoints(hitDie: number, rng: Rng): HitPointChoice {
  return { kind: 'roll', value: rng.nextInt(1, hitDie) };
}

// Generated from src/domain/character/levelUp.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type MechanicsRegistry, standardMechanics } from '../mechanics/MechanicsRegistry.ts';
import type { RuleProfile } from '../rules/RuleProfile.ts';
import type { Rng } from '../shared/Rng.ts';
import type { HitPointChoice, LevelUpChoice, LevelUpOptions, LevelUpResult } from './Advancement.ts';
import type { Character } from './Character.ts';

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

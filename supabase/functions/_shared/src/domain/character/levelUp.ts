// Generated from src/domain/character/levelUp.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type MechanicsRegistry, standardMechanics } from '../mechanics/MechanicsRegistry.ts';
import type { RuleProfile } from '../rules/RuleProfile.ts';
import type { Rng } from '../shared/Rng.ts';
import type { HitPointChoice, LevelUpChoice, LevelUpOptions, LevelUpResult } from './Advancement.ts';
import type { Character } from './Character.ts';

/** What the character can pick for its next level; nothing when it has not the XP or is at the maximum level. */
export function levelUpOptions(
  character: Character,
  profile: RuleProfile,
  mechanics: MechanicsRegistry = standardMechanics,
): LevelUpOptions {
  return mechanics.forProfile(profile).advancement.levelUpOptions(character, profile);
}

/** The character after taking the level, or the issues of the choice. */
export function applyLevelUp(
  character: Character,
  choice: LevelUpChoice,
  profile: RuleProfile,
  mechanics: MechanicsRegistry = standardMechanics,
): LevelUpResult {
  return mechanics.forProfile(profile).advancement.applyLevelUp(character, choice, profile);
}

/** The hit points of a level rolled with the hit die of the class. */
export function rollHitPoints(hitDie: number, rng: Rng): HitPointChoice {
  return { kind: 'roll', value: rng.nextInt(1, hitDie) };
}

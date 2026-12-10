import type { LevelUpChoice, LevelUpOptions, LevelUpResult } from '../character/Advancement';
import type { Character } from '../character/Character';
import type { ValidationIssue } from '../character/ValidationIssue';
import type { RuleProfile } from '../rules/RuleProfile';

/**
 * How a profile makes characters and lets them grow: what a valid new character is, what a level
 * up offers and what taking it does. It must be pure and deterministic (dice are rolled by the
 * caller, with its own `Rng`, and passed in), report what is wrong as typed issues rather than
 * throwing, and refuse with a `CharacterRulesError` only a character the profile cannot work out.
 */
export interface AdvancementPolicy {
  /** What is wrong with a character as a level 1 character: errors that keep it from being valid, and warnings that do not. */
  validateCreation(character: Character, profile: RuleProfile): ValidationIssue[];
  /** What the character can pick for its next level; nothing when it cannot take it yet. */
  levelUpOptions(character: Character, profile: RuleProfile): LevelUpOptions;
  /** The character after the level, or what is wrong with the choice; the character is left untouched. */
  applyLevelUp(character: Character, choice: LevelUpChoice, profile: RuleProfile): LevelUpResult;
}

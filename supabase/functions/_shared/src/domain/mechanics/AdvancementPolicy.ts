// Generated from src/domain/mechanics/AdvancementPolicy.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { LevelUpChoice, LevelUpOptions, LevelUpResult } from '../character/Advancement.ts';
import type { Character } from '../character/Character.ts';
import type { ValidationIssue } from '../character/ValidationIssue.ts';
import type {
  CharacterClass,
  Feat,
  FeatureChoice,
  FeatureOption,
  RuleProfile,
} from '../rules/RuleProfile.ts';

/** A choice of skills a class feature asks for. */
export type SkillChoice = Extract<FeatureChoice, { kind: 'skill' }>;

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
  /** The skills a choice offers the character, before any the level up takes out. */
  offeredSkillIds(
    character: Character,
    profile: RuleProfile,
    choice: SkillChoice,
    definition: CharacterClass,
  ): string[];
  /** Whether an option can be picked at the class level, given the options picked with it. */
  optionMet(option: FeatureOption, classLevel: number, picks: readonly string[]): boolean;
  /** The highest score the feat lets an ability reach. */
  abilityScoreMaximum(feat: Pick<Feat, 'category'>): number;
  /** The spells the subclass always has prepared at the class level, so that picking them again would be wasted. */
  alwaysPreparedSpellIds(
    definition: Pick<CharacterClass, 'subclasses'>,
    subclassId: string | null,
    classLevel: number,
    pickedOptionIds: readonly string[],
  ): string[];
}

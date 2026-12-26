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

export type SkillChoice = Extract<FeatureChoice, { kind: 'skill' }>;

/**
 * Must be pure and deterministic (dice are rolled by the caller) and report problems as typed
 * issues, throwing `CharacterRulesError` only for a character the profile cannot work out.
 */
export interface AdvancementPolicy {
  /** As a level 1 character: errors and warnings. */
  validateCreation(character: Character, profile: RuleProfile): ValidationIssue[];
  /** Nothing when it cannot take the level yet. */
  levelUpOptions(character: Character, profile: RuleProfile): LevelUpOptions;
  /** Must not mutate the character. */
  applyLevelUp(character: Character, choice: LevelUpChoice, profile: RuleProfile): LevelUpResult;
  /** Before any the level up takes out. */
  offeredSkillIds(
    character: Character,
    profile: RuleProfile,
    choice: SkillChoice,
    definition: CharacterClass,
  ): string[];
  /** Given the options picked with it. */
  optionMet(option: FeatureOption, classLevel: number, picks: readonly string[]): boolean;
  /** The highest score the feat lets an ability reach. */
  abilityScoreMaximum(feat: Pick<Feat, 'category'>): number;
  /** Picking them again would be wasted. */
  alwaysPreparedSpellIds(
    definition: Pick<CharacterClass, 'subclasses'>,
    subclassId: string | null,
    classLevel: number,
    pickedOptionIds: readonly string[],
  ): string[];
}

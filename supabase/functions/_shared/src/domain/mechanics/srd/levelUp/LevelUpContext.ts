// Generated from src/domain/mechanics/srd/levelUp/LevelUpContext.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type {
  ClassAdvancementOption,
  FeatDetails,
  FeatureChoiceRequest,
  LevelUpChoice,
} from '../../../character/Advancement.ts';
import { issueIf, type ValidationIssue } from '../../../character/ValidationIssue.ts';
import type { AbilityId, CharacterClass } from '../../../rules/RuleProfile.ts';
import type { ChoiceOf } from '../featureRequests.ts';
import type { ResolvedCharacter } from '../resolveCharacter.ts';

const NO_DETAILS: FeatDetails = { choices: null, abilityIncreases: {} };

export const where = ({ featureId, choice }: FeatureChoiceRequest): string =>
  `${featureId}.${choice.id}`;

export const detailsOf = (details: LevelUpChoice['featDetails'], featId: string): FeatDetails =>
  Object.hasOwn(details, featId) ? (details[featId] as FeatDetails) : NO_DETAILS;

export interface Context {
  readonly resolved: ResolvedCharacter;
  readonly scores: ReadonlyMap<AbilityId, number>;
  readonly definition: CharacterClass;
  readonly option: ClassAdvancementOption;
  readonly choice: LevelUpChoice;
}

export const wrongCount = (
  request: FeatureChoiceRequest,
  picks: readonly string[],
): ValidationIssue[] =>
  issueIf(picks.length !== request.count, 'feature-choice-count-mismatch', where(request));

export const isExpertise = ({ pool }: ChoiceOf<'skill'>): boolean => pool.source === 'proficient';

export const isAlternative = (
  { alternatives }: ChoiceOf<'feat'>,
  pick: string | undefined,
): boolean => alternatives.some(({ id }) => id === pick);

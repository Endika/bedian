// Generated from src/domain/mechanics/srd/featureRequests.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { FeatureChoiceRequest } from '../../character/Advancement.ts';
import type {
  CharacterClass,
  ClassFeature,
  FeatureChoice,
  FeatureOption,
  ProgressionColumn,
} from '../../rules/RuleProfile.ts';

/** The picks of an options choice held at a class level: those of the progression it follows, or its count from the level of the feature. */
function optionsHeldAt(
  feature: ClassFeature,
  choice: Extract<FeatureChoice, { kind: 'options' }>,
  definition: CharacterClass,
  level: number,
): number {
  if (level < feature.level) {
    return 0;
  }
  if (choice.countProgressionId === null) {
    return choice.count;
  }
  const column = definition.progression.find(
    ({ id }) => id === choice.countProgressionId,
  ) as ProgressionColumn;
  return column.values[level - 1] as number;
}

function requestOf(
  feature: ClassFeature,
  choice: FeatureChoice,
  definition: CharacterClass,
  level: number,
): FeatureChoiceRequest[] {
  if (choice.kind === 'options') {
    const held = optionsHeldAt(feature, choice, definition, level);
    return held === optionsHeldAt(feature, choice, definition, level - 1)
      ? []
      : [{ featureId: feature.id, choice, count: held, eligibleFeatIds: [] }];
  }
  if (!feature.levels.includes(level)) {
    return [];
  }
  if (choice.kind === 'feat') {
    return [{ featureId: feature.id, choice, count: 1, eligibleFeatIds: [] }];
  }
  return [{ featureId: feature.id, choice, count: choice.count, eligibleFeatIds: [] }];
}

/** What the features ask the character to pick when it reaches the class level. */
export type ChoiceOf<K extends FeatureChoice['kind']> = Extract<FeatureChoice, { kind: K }>;

export function choiceRequests(
  features: readonly ClassFeature[],
  definition: CharacterClass,
  level: number,
): FeatureChoiceRequest[] {
  return features.flatMap((feature) =>
    feature.choices.flatMap((choice) => requestOf(feature, choice, definition, level)),
  );
}

/** Whether an option can be picked at the class level, given the options picked with it. */
export function optionMet(
  { prerequisite }: FeatureOption,
  classLevel: number,
  picks: readonly string[],
): boolean {
  return (
    prerequisite === undefined ||
    ((prerequisite.level === undefined || classLevel >= prerequisite.level) &&
      (prerequisite.optionId === undefined || picks.includes(prerequisite.optionId)))
  );
}

/** What was picked for a request, from the picks by feature id and then by choice id. */
export const picksFor = (
  picks: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>,
  { featureId, choice }: FeatureChoiceRequest,
): readonly string[] =>
  Object.entries(picks)
    .filter(([key]) => key === featureId)
    .flatMap(([, byChoice]) => Object.entries(byChoice))
    .filter(([key]) => key === choice.id)
    .flatMap(([, ids]) => ids);

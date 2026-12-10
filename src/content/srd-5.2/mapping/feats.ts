import type {
  AbilityId,
  Feat,
  FeatCategory,
  FeatPrerequisite,
} from '../../../domain/rules/RuleProfile.ts';
import type { ClassFixes } from './fixes.ts';
import { type Glossary, translate } from './glossary.ts';
import type { RawFeat } from './raw.ts';

const CATEGORIES: readonly FeatCategory[] = ['origin', 'general', 'fighting-style', 'epic-boon'];

function mapAbilityScore(
  featId: string,
  scores: NonNullable<RawFeat['prerequisite_options']>['from']['options'],
): NonNullable<FeatPrerequisite['abilityScore']> {
  const minimums = new Set(scores.map(({ minimum_score }) => minimum_score));
  const [minimum, ...others] = minimums;
  if (minimum === undefined || others.length > 0) {
    throw new Error(`Feat "${featId}" asks for different scores in each ability`);
  }
  return {
    abilities: scores.map(({ ability_score }) => ability_score.index as AbilityId),
    minimum,
  };
}

function mapPrerequisite(raw: RawFeat): FeatPrerequisite | null {
  const minLevel = raw.prerequisites?.minimum_level ?? null;
  const featureName = raw.prerequisites?.feature_named;
  const scores = raw.prerequisite_options?.from.options;
  if (minLevel === null && featureName === undefined && scores === undefined) {
    return null;
  }
  return {
    minLevel,
    abilityScore: scores ? mapAbilityScore(raw.index, scores) : null,
    featureId: featureName === undefined ? null : featureName.toLowerCase().replaceAll(' ', '-'),
  };
}

export function mapFeats(
  raw: readonly RawFeat[],
  glossary: Glossary,
  { featIncreases, featChoices }: Pick<ClassFixes, 'featIncreases' | 'featChoices'>,
): Feat[] {
  const ids = raw.map(({ index }) => index);
  for (const id of Object.keys(featIncreases)) {
    if (!ids.includes(id)) {
      throw new Error(`The ability increase of "${id}" belongs to no feat`);
    }
  }
  for (const id of Object.keys(featChoices)) {
    if (!ids.includes(id)) {
      throw new Error(`The choices of "${id}" belong to no feat`);
    }
  }
  return raw.map((feat) => {
    const category = CATEGORIES.find((candidate) => candidate === feat.type);
    if (category === undefined) {
      throw new Error(`Feat "${feat.index}" has an unsupported type "${feat.type}"`);
    }
    return {
      id: feat.index,
      category,
      prerequisite: mapPrerequisite(feat),
      repeatable: feat.repeatable !== undefined,
      abilityIncrease: featIncreases[feat.index] ?? null,
      choices: featChoices[feat.index] ?? null,
      ...translate(glossary, 'feats', feat.index),
    };
  });
}

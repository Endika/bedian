import type {
  ClassFeature,
  FeatureChoice,
  FeatureOption,
  Subclass,
  Trait,
} from '../../../domain/rules/RuleProfile.ts';
import type { ChoiceSpec, ClassFixes } from './fixes.ts';
import { type Glossary, translate } from './glossary.ts';
import type { RawClass, RawFeature } from './raw.ts';
import { mapAlwaysPrepared } from './subclassSpells.ts';

/** What the features of every class are mapped with, built once. */
export interface FeatureContext {
  /** The class levels that give each feature, by feature id. */
  readonly levelsOf: ReadonlyMap<string, readonly number[]>;
  readonly glossary: Glossary;
  readonly fixes: Pick<
    ClassFixes,
    'choices' | 'optionGrants' | 'optionPrerequisites' | 'subclassSpells' | 'featureLanguages'
  >;
}

function traits(ids: readonly string[], glossary: Glossary): Trait[] {
  return ids.map((id) => ({ id, ...translate(glossary, 'featureOptions', id) }));
}

function options(ids: readonly string[], context: FeatureContext): FeatureOption[] {
  const { glossary, fixes } = context;
  return traits(ids, glossary).map((trait) => {
    const grants = fixes.optionGrants[trait.id];
    const prerequisite = fixes.optionPrerequisites[trait.id];
    return {
      ...trait,
      ...(grants !== undefined && { grants }),
      ...(prerequisite !== undefined && { prerequisite }),
    };
  });
}

function resolveChoice(spec: ChoiceSpec, context: FeatureContext): FeatureChoice {
  if (spec.kind === 'feat') {
    const { alternativeIds, ...rest } = spec;
    return { ...rest, alternatives: traits(alternativeIds, context.glossary) };
  }
  if (spec.kind === 'options') {
    const { optionIds, ...rest } = spec;
    return { ...rest, options: options(optionIds, context) };
  }
  return spec;
}

/** The class level a feature is gained at: its level index ends with it, as in `barbarian-3`. */
export function featureLevel(raw: RawFeature): number {
  const level = Number(raw.level.index.split('-').at(-1));
  if (!Number.isInteger(level) || level < 1) {
    throw new Error(`Feature "${raw.index}" has no class level`);
  }
  return level;
}

export function mapFeature(raw: RawFeature, context: FeatureContext): ClassFeature {
  const level = featureLevel(raw);
  const levels = context.levelsOf.get(raw.index);
  if (levels === undefined || levels[0] !== level) {
    throw new Error(`Feature "${raw.index}" is not in the level rows of its level`);
  }
  const { name, description } = translate(context.glossary, 'classFeatures', raw.index);
  if (description === '') {
    throw new Error(`Feature "${raw.index}" has no Spanish text`);
  }
  return {
    id: raw.index,
    name,
    level,
    levels,
    description,
    languageIds: context.fixes.featureLanguages[raw.index] ?? [],
    choices: (context.fixes.choices[raw.index] ?? []).map((spec) => resolveChoice(spec, context)),
  };
}

/** The features of a class, or of one of its subclasses, from the lowest level up. */
export function mapFeatures(
  raw: readonly RawFeature[],
  classId: string,
  subclassId: string | undefined,
  context: FeatureContext,
): ClassFeature[] {
  return raw
    .filter((feature) => feature.class.index === classId && feature.subclass?.index === subclassId)
    .map((feature) => mapFeature(feature, context))
    .sort((a, b) => a.level - b.level);
}

export function mapSubclasses(
  raw: RawClass,
  features: readonly RawFeature[],
  context: FeatureContext,
  spellIds: ReadonlySet<string>,
): Subclass[] {
  return raw.subclasses.map(({ index }) => ({
    id: index,
    name: translate(context.glossary, 'subclasses', index).name,
    features: mapFeatures(features, raw.index, index, context),
    alwaysPreparedSpells: mapAlwaysPrepared(index, spellIds, context.fixes.subclassSpells),
  }));
}

/** The ids of every option the choices offer. */
export function optionIdsOf(choices: ClassFixes['choices']): string[] {
  const ids: string[] = [];
  for (const specs of Object.values(choices)) {
    for (const spec of specs) {
      if (spec.kind === 'options') {
        ids.push(...spec.optionIds);
      }
    }
  }
  return ids;
}

/** Picks, grants and prerequisites of features or options the data no longer has: the data changed. */
export function assertChoicesUsed(
  featureIds: ReadonlySet<string>,
  fixes: Pick<ClassFixes, 'choices' | 'optionGrants' | 'optionPrerequisites' | 'featureLanguages'>,
): void {
  for (const id of Object.keys(fixes.choices)) {
    if (!featureIds.has(id)) {
      throw new Error(`The choices of feature "${id}" match no feature`);
    }
  }
  for (const id of Object.keys(fixes.featureLanguages)) {
    if (!featureIds.has(id)) {
      throw new Error(`The languages of feature "${id}" match no feature`);
    }
  }
  const optionIds = new Set(optionIdsOf(fixes.choices));
  for (const id of [
    ...Object.keys(fixes.optionGrants),
    ...Object.keys(fixes.optionPrerequisites),
  ]) {
    if (!optionIds.has(id)) {
      throw new Error(`The data of option "${id}" matches no option`);
    }
  }
}

import type { Character, ClassLevels, FeatSelection } from '../../character/Character';
import {
  CharacterRulesError,
  type CharacterRulesReason,
} from '../../character/CharacterRulesError';
import type {
  Armor,
  Background,
  CharacterClass,
  ClassFeature,
  Feat,
  FeatureChoice,
  FeatureOption,
  RuleProfile,
  Species,
  SpeciesChoice,
} from '../../rules/RuleProfile';

export interface ResolvedClass {
  readonly levels: ClassLevels;
  readonly definition: CharacterClass;
}

export interface ResolvedFeat {
  readonly selection: FeatSelection;
  readonly feat: Feat;
}

/** An option of a class feature the character picked and has the level for. */
export interface ResolvedFeatureOption {
  readonly option: FeatureOption;
  readonly classLevel: number;
}

/** What the character picked when it chose its species, by kind of choice. */
export interface SpeciesPicks {
  readonly lineageOptionIds: readonly string[];
  readonly skillIds: readonly string[];
  readonly featIds: readonly string[];
}

/** A character whose references the profile has, with the parts the rules work on found. */
export interface ResolvedCharacter {
  readonly character: Character;
  readonly profile: RuleProfile;
  readonly species: Species;
  readonly speciesPicks: SpeciesPicks;
  readonly background: Background;
  /** The class the character started with. */
  readonly firstClass: ResolvedClass;
  readonly classes: readonly ResolvedClass[];
  readonly featSelections: readonly ResolvedFeat[];
  readonly featureOptions: readonly ResolvedFeatureOption[];
  readonly totalLevel: number;
  readonly bodyArmor: Armor | null;
  readonly shield: Armor | null;
}

function find<T extends { readonly id: string }>(
  reason: CharacterRulesReason,
  entries: readonly T[],
  id: string,
): T {
  const found = entries.find((entry) => entry.id === id);
  if (found === undefined) {
    throw new CharacterRulesError(reason, id);
  }
  return found;
}

/** The features of a class the character has the subclass for. */
export function featuresOf({ levels, definition }: ResolvedClass): ClassFeature[] {
  return [
    ...definition.features,
    ...definition.subclasses
      .filter(({ id }) => id === levels.subclassId)
      .flatMap((subclass) => subclass.features),
  ];
}

function resolveClass(levels: ClassLevels, profile: RuleProfile): ResolvedClass {
  const definition = find('unknown-class', profile.classes, levels.classId);
  if (levels.subclassId !== null) {
    find('unknown-subclass', definition.subclasses, levels.subclassId);
  }
  if (!Number.isInteger(levels.level) || levels.level < 1) {
    throw new CharacterRulesError('invalid-level', String(levels.level));
  }
  return { levels, definition };
}

function assertEachClassOnce(classes: readonly ClassLevels[]): void {
  const ids = classes.map(({ classId }) => classId);
  const repeated = ids.find((id, index) => ids.indexOf(id) !== index);
  if (repeated !== undefined) {
    throw new CharacterRulesError('duplicate-class', repeated);
  }
}

function resolveFeat(
  selection: FeatSelection,
  profile: RuleProfile,
  originFeatIds: ReadonlyMap<string, readonly string[]>,
): ResolvedFeat {
  const feat = find('unknown-feat', profile.feats, selection.featId);
  const { source } = selection;
  if (source.kind === 'class') {
    find('unknown-class', profile.classes, source.classId);
  } else if (!(originFeatIds.get(source.kind) as readonly string[]).includes(feat.id)) {
    throw new CharacterRulesError('wrong-feat-source', feat.id);
  }
  return { selection, feat };
}

function accepts(choice: SpeciesChoice, optionId: string, profile: RuleProfile): boolean {
  switch (choice.kind) {
    case 'lineage':
      return choice.options.some(({ id }) => id === optionId);
    case 'skill':
      return choice.skillIds.includes(optionId);
    case 'feat':
      return profile.feats.some(
        ({ id, category }) => id === optionId && category === choice.category,
      );
  }
}

function resolveSpeciesChoices(
  character: Character,
  species: Species,
  profile: RuleProfile,
): SpeciesPicks {
  const picks = Object.entries(character.speciesChoices).map(([choiceId, optionId]) => {
    const choice = find('unknown-species-choice', species.choices, choiceId);
    if (!accepts(choice, optionId, profile)) {
      throw new CharacterRulesError('unknown-species-choice', `${choiceId}:${optionId}`);
    }
    return { kind: choice.kind, optionId };
  });
  const optionsOf = (kind: SpeciesChoice['kind']): string[] =>
    picks.filter((pick) => pick.kind === kind).map(({ optionId }) => optionId);
  return {
    lineageOptionIds: optionsOf('lineage'),
    skillIds: optionsOf('skill'),
    featIds: optionsOf('feat'),
  };
}

function resolveFeatureOptions(
  character: Character,
  classes: readonly ResolvedClass[],
): ResolvedFeatureOption[] {
  return Object.entries(character.classFeatureChoices).flatMap(([featureId, picks]) => {
    const owner = classes.find((resolved) =>
      featuresOf(resolved).some(({ id }) => id === featureId),
    );
    if (owner === undefined) {
      throw new CharacterRulesError('unknown-class-feature-choice', featureId);
    }
    const feature = featuresOf(owner).find(({ id }) => id === featureId) as ClassFeature;
    const classLevel = owner.levels.level;
    return Object.entries(picks).flatMap(([choiceId, optionId]) => {
      const option = feature.choices
        .filter(
          (choice): choice is Extract<FeatureChoice, { kind: 'options' }> =>
            choice.kind === 'options' && choice.id === choiceId,
        )
        .flatMap((choice) => choice.options)
        .find(({ id }) => id === optionId);
      if (option === undefined) {
        throw new CharacterRulesError(
          'unknown-class-feature-choice',
          `${featureId}.${choiceId}:${optionId}`,
        );
      }
      return feature.level <= classLevel ? [{ option, classLevel }] : [];
    });
  });
}

function assertReferences(character: Character, profile: RuleProfile): void {
  const { proficiencies } = character;
  for (const skillId of [...proficiencies.skillIds, ...proficiencies.expertiseSkillIds]) {
    find('unknown-skill', profile.skills, skillId);
  }
  for (const languageId of proficiencies.languageIds) {
    find('unknown-language', profile.languages, languageId);
  }
  const items = [...profile.items, ...profile.weapons, ...profile.armors];
  for (const itemId of [
    ...proficiencies.toolIds,
    ...proficiencies.weaponIds,
    ...character.equipment.map((entry) => entry.itemId),
  ]) {
    find('unknown-item', items, itemId);
  }
  for (const spellId of [...character.spells.knownSpellIds, ...character.spells.preparedSpellIds]) {
    find('unknown-spell', profile.spells, spellId);
  }
}

function singleOrNone(worn: readonly Armor[], reason: CharacterRulesReason): Armor | null {
  const [first, second] = worn;
  if (second !== undefined) {
    throw new CharacterRulesError(reason, worn.map(({ id }) => id).join(','));
  }
  return first === undefined ? null : first;
}

function equippedArmors(character: Character, profile: RuleProfile): readonly Armor[] {
  const equippedIds = character.equipment.filter(({ equipped }) => equipped).map((e) => e.itemId);
  return profile.armors.filter(({ id }) => equippedIds.includes(id));
}

/** Finds everything the rules need in the profile, or says with a `CharacterRulesError` what is missing. */
export function resolveCharacter(character: Character, profile: RuleProfile): ResolvedCharacter {
  const classes = character.classes.map((levels) => resolveClass(levels, profile));
  const [firstClass] = classes;
  if (firstClass === undefined) {
    throw new CharacterRulesError('no-class', character.id);
  }
  assertEachClassOnce(character.classes);
  const totalLevel = classes.reduce((sum, { levels }) => sum + levels.level, 0);
  if (totalLevel > profile.maxLevel) {
    throw new CharacterRulesError('invalid-level', String(totalLevel));
  }
  const species = find('unknown-species', profile.species, character.speciesId);
  const speciesPicks = resolveSpeciesChoices(character, species, profile);
  const background = find('unknown-background', profile.backgrounds, character.backgroundId);
  const originFeatIds = new Map([
    ['background', [background.originFeat]],
    ['species', speciesPicks.featIds],
  ]);
  const featSelections = character.feats.map((selection) =>
    resolveFeat(selection, profile, originFeatIds),
  );
  const featureOptions = resolveFeatureOptions(character, classes);
  assertReferences(character, profile);
  const worn = equippedArmors(character, profile);
  return {
    character,
    profile,
    species,
    speciesPicks,
    background,
    firstClass,
    classes,
    featSelections,
    featureOptions,
    totalLevel,
    bodyArmor: singleOrNone(
      worn.filter(({ category }) => category !== 'shield'),
      'several-armors',
    ),
    shield: singleOrNone(
      worn.filter(({ category }) => category === 'shield'),
      'several-shields',
    ),
  };
}

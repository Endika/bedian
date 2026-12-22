// Generated from src/domain/mechanics/srd/resolveCharacter.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character, ClassLevels, FeatChoices, FeatSelection } from '../../character/Character.ts';
import {
  CharacterRulesError,
  type CharacterRulesReason,
} from '../../character/CharacterRulesError.ts';
import { wornHomebrew } from '../../character/Homebrew.ts';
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
} from '../../rules/RuleProfile.ts';

export interface ResolvedClass {
  readonly levels: ClassLevels;
  readonly definition: CharacterClass;
}

export interface ResolvedFeat {
  readonly selection: FeatSelection;
  readonly feat: Feat;
}

/** The origin feat of the background or of the Versatile trait of the species, with what was picked for it. */
export interface ResolvedOriginFeat {
  readonly source: 'background' | 'species';
  readonly feat: Feat;
  readonly choices: FeatChoices | null;
}

/** An option of a class feature the character picked and has the level for. */
export interface ResolvedFeatureOption {
  /** The class that has the feature the option belongs to. */
  readonly classId: string;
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
  readonly originFeats: readonly ResolvedOriginFeat[];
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

function resolveFeat(selection: FeatSelection, profile: RuleProfile): ResolvedFeat {
  const feat = find('unknown-feat', profile.feats, selection.featId);
  find('unknown-class', profile.classes, selection.source.classId);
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

/** The options the choices of a feature with the id offer: their options, or the alternatives to the feat of a choice of feat. */
function optionsOfChoice(feature: ClassFeature, choiceId: string): FeatureOption[] {
  const asked = feature.choices.filter(({ id }) => id === choiceId);
  return [
    ...asked
      .filter(
        (choice): choice is Extract<FeatureChoice, { kind: 'options' }> =>
          choice.kind === 'options',
      )
      .flatMap((choice) => choice.options),
    ...asked
      .filter(
        (choice): choice is Extract<FeatureChoice, { kind: 'feat' }> => choice.kind === 'feat',
      )
      .flatMap((choice) => choice.alternatives),
  ];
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
    return Object.entries(picks).flatMap(([choiceId, optionIds]) =>
      optionIds.flatMap((optionId) => {
        const option = optionsOfChoice(feature, choiceId).find(({ id }) => id === optionId);
        if (option === undefined) {
          throw new CharacterRulesError(
            'unknown-class-feature-choice',
            `${featureId}.${choiceId}:${optionId}`,
          );
        }
        return feature.level <= classLevel
          ? [{ classId: owner.definition.id, option, classLevel }]
          : [];
      }),
    );
  });
}

/** What the feats had their takers pick, whoever took them. */
function featChoicesOf(character: Character): FeatChoices[] {
  const { background, species } = character.originFeats;
  return [background, species, ...character.feats.map(({ choices }) => choices)].filter(
    (choices): choices is FeatChoices => choices !== null,
  );
}

function assertReferences(character: Character, profile: RuleProfile): void {
  const { proficiencies } = character;
  const picked = featChoicesOf(character);
  const proficiencyPicks = picked.filter(
    (choices): choices is Extract<FeatChoices, { kind: 'proficiencies' }> =>
      choices.kind === 'proficiencies',
  );
  const spellPicks = picked.filter(
    (choices): choices is Extract<FeatChoices, { kind: 'spells' }> => choices.kind === 'spells',
  );
  const featSkills = proficiencyPicks.flatMap(({ skillIds }) => skillIds);
  const featTools = proficiencyPicks.flatMap(({ toolIds }) => toolIds);
  const featSpells = spellPicks.flatMap(({ cantripIds, spellIds }) => [...cantripIds, ...spellIds]);
  for (const skillId of [
    ...proficiencies.skillIds,
    ...proficiencies.expertiseSkillIds,
    ...featSkills,
  ]) {
    find('unknown-skill', profile.skills, skillId);
  }
  for (const languageId of proficiencies.languageIds) {
    find('unknown-language', profile.languages, languageId);
  }
  const items = [...profile.items, ...profile.weapons, ...profile.armors];
  for (const currencyId of Object.keys(character.coins)) {
    find('unknown-currency', profile.currencies, currencyId);
  }
  for (const itemId of [
    ...proficiencies.toolIds,
    ...(proficiencies.backgroundToolId === null ? [] : [proficiencies.backgroundToolId]),
    ...character.creation.purchases.map((purchase) => purchase.itemId),
    ...featTools,
    ...proficiencies.weaponIds,
    ...Object.values(character.weaponMasteryIds).flat(),
    ...character.equipment.map((entry) => entry.itemId),
  ]) {
    find('unknown-item', items, itemId);
  }
  for (const { baseItemId, baseKind } of character.homebrew ?? []) {
    if (baseKind === 'spell') find('unknown-spell', profile.spells, baseItemId);
    else find('unknown-item', items, baseItemId);
  }
  const { byClass, bonusCantripIds } = character.spells;
  for (const spellId of [
    ...Object.values(byClass).flatMap(({ cantripIds, preparedIds, spellbookIds }) => [
      ...cantripIds,
      ...preparedIds,
      ...spellbookIds,
    ]),
    ...Object.values(bonusCantripIds).flat(),
    ...featSpells,
  ]) {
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
  const equippedIds = [
    ...character.equipment.filter(({ equipped }) => equipped).map((e) => e.itemId),
    ...wornHomebrew(character.homebrew).map((item) => item.baseItemId),
  ];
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
  const featSelections = character.feats.map((selection) => resolveFeat(selection, profile));
  const originFeats: ResolvedOriginFeat[] = [
    {
      source: 'background' as const,
      featId: background.originFeat,
      choices: character.originFeats.background,
    },
    ...speciesPicks.featIds.slice(0, 1).map((featId) => ({
      source: 'species' as const,
      featId,
      choices: character.originFeats.species,
    })),
  ].map(({ featId, ...entry }) => ({
    ...entry,
    feat: find('unknown-feat', profile.feats, featId),
  }));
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
    originFeats,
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

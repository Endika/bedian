// Generated from src/application/character/levelUp/requests.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type {
  ClassAdvancementOption,
  FeatureChoiceRequest,
} from '../../../domain/character/Advancement.ts';
import type { Character } from '../../../domain/character/Character.ts';
import {
  type MechanicsRegistry,
  standardMechanics,
} from '../../../domain/mechanics/MechanicsRegistry.ts';
import type {
  CharacterClass,
  Feat,
  FeatureOption,
  RuleProfile,
  Trait,
} from '../../../domain/rules/RuleProfile.ts';

export type Picks = Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>;

export const requestKey = ({ featureId, choice }: FeatureChoiceRequest): string =>
  `${featureId}.${choice.id}`;

export function requestsFor(
  option: ClassAdvancementOption,
  subclassId: string | null,
): FeatureChoiceRequest[] {
  return [
    ...option.featureChoices,
    ...option.subclasses
      .filter((subclass) => subclass.subclassId === subclassId)
      .flatMap(({ featureChoices }) => featureChoices),
  ];
}

export function picksOf(picks: Picks, { featureId, choice }: FeatureChoiceRequest): string[] {
  return Object.entries(picks)
    .filter(([key]) => key === featureId)
    .flatMap(([, byChoice]) => Object.entries(byChoice))
    .filter(([key]) => key === choice.id)
    .flatMap(([, ids]) => ids);
}

interface Entry {
  readonly featureId: string;
  readonly choiceId: string;
  readonly ids: readonly string[];
}

const grouped = (entries: readonly Entry[]): Picks =>
  Object.fromEntries(
    [...new Set(entries.map(({ featureId }) => featureId))].map((featureId) => [
      featureId,
      Object.fromEntries(
        entries
          .filter((entry) => entry.featureId === featureId)
          .map(({ choiceId, ids }) => [choiceId, ids]),
      ),
    ]),
  );

/** A choice that grows asks for all of them again. */
export function heldPicks(character: Character, option: ClassAdvancementOption): Picks {
  const requests = [
    ...option.featureChoices,
    ...option.subclasses.flatMap((subclass) => subclass.featureChoices),
  ];
  return grouped(
    requests
      .filter(({ choice }) => choice.kind === 'options')
      .map(({ featureId, choice }) => ({
        featureId,
        choiceId: choice.id,
        ids: Object.entries(character.classFeatureChoices)
          .filter(([key]) => key === featureId)
          .flatMap(([, byChoice]) => Object.entries(byChoice))
          .filter(([key]) => key === choice.id)
          .flatMap(([, ids]) => ids),
      }))
      .filter(({ ids }) => ids.length > 0),
  );
}

/** Drops leftovers of a class or subclass no longer picked. */
export function standingPicks(requests: readonly FeatureChoiceRequest[], picks: Picks): Picks {
  return grouped(
    requests.map((request) => ({
      featureId: request.featureId,
      choiceId: request.choice.id,
      ids: picksOf(picks, request),
    })),
  );
}

export type RequestView =
  | {
      readonly kind: 'skill';
      readonly request: FeatureChoiceRequest;
      readonly offered: readonly string[];
    }
  | {
      readonly kind: 'language';
      readonly request: FeatureChoiceRequest;
      readonly offered: readonly string[];
    }
  | {
      readonly kind: 'options';
      readonly request: FeatureChoiceRequest;
      readonly options: readonly FeatureOption[];
    }
  | {
      readonly kind: 'feat';
      readonly request: FeatureChoiceRequest;
      readonly feats: readonly Feat[];
      readonly alternatives: readonly Trait[];
    };

export function requestView(
  request: FeatureChoiceRequest,
  option: ClassAdvancementOption,
  character: Character,
  profile: RuleProfile,
  picks: Picks,
  mechanics: MechanicsRegistry = standardMechanics,
): RequestView {
  const { choice } = request;
  const { advancement } = mechanics.forProfile(profile);
  switch (choice.kind) {
    case 'skill':
      return {
        kind: 'skill',
        request,
        offered: advancement
          .offeredSkillIds(character, profile, choice, definitionOf(profile, option.classId))
          .filter(
            (id) =>
              choice.pool.source !== 'proficient' ||
              !character.proficiencies.expertiseSkillIds.includes(id),
          ),
      };
    case 'language': {
      const known = [
        profile.languageTables.standard.knownByAllId,
        ...character.proficiencies.languageIds,
      ];
      return {
        kind: 'language',
        request,
        offered: profile.languages.map(({ id }) => id).filter((id) => !known.includes(id)),
      };
    }
    case 'options':
      return {
        kind: 'options',
        request,
        options: choice.options.filter((candidate) =>
          advancement.optionMet(candidate, option.newLevel, picksOf(picks, request)),
        ),
      };
    case 'feat':
      return {
        kind: 'feat',
        request,
        feats: profile.feats.filter(
          ({ id, choices }) => request.eligibleFeatIds.includes(id) && choices === null,
        ),
        alternatives: choice.alternatives,
      };
  }
}

export const definitionOf = (profile: RuleProfile, classId: string): CharacterClass =>
  profile.classes.filter(({ id }) => id === classId)[0] as CharacterClass;

export function featureNameOf(profile: RuleProfile, featureId: string): string {
  const found = profile.classes
    .flatMap(({ features, subclasses }) => [...features, ...subclasses.flatMap((s) => s.features)])
    .find(({ id }) => id === featureId);
  return found === undefined ? featureId : found.name;
}

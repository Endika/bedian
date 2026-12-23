// Generated from src/domain/rules/assertEffects.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { ProfileError } from './ProfileError.ts';
import type { ProfileIds } from './profileIds.ts';
import type {
  AbilityId,
  CharacterClass,
  ClassFeature,
  Effect,
  RuleProfile,
  Species,
} from './RuleProfile.ts';

function effectAbilities(effect: Effect): readonly AbilityId[] {
  if ('abilities' in effect) return effect.abilities === 'all' ? [] : effect.abilities;
  if ('ability' in effect) return [effect.ability];
  return [];
}

/** A feature and what is chosen in it, as each may have effects of its own. */
const sourcesOfFeature = ({ id, choices }: ClassFeature) => [
  { id },
  ...choices.filter((choice) => choice.kind === 'options').flatMap(({ options }) => options),
  ...choices.filter((choice) => choice.kind === 'feat').flatMap(({ alternatives }) => alternatives),
];

/** The class of each feature, and of each option of a feature, that may have effects. */
function classOfSource(classes: readonly CharacterClass[]): ReadonlyMap<string, CharacterClass> {
  return new Map(
    classes.flatMap((characterClass) =>
      [characterClass, ...characterClass.subclasses]
        .flatMap(({ features }) => features)
        .flatMap(sourcesOfFeature)
        .map(({ id }): [string, CharacterClass] => [id, characterClass]),
    ),
  );
}

const sourcesOfSpecies = ({ traits, choices }: Species) => [
  ...traits,
  ...choices.filter((choice) => choice.kind === 'lineage').flatMap(({ options }) => options),
];

/** What only the features of a class can do: count its levels, or read a column of its table. */
function assertClassEffect(id: string, effect: Effect, owner: CharacterClass | undefined): void {
  if (owner === undefined && effect.kind === 'max-hp' && effect.scope === 'class') {
    throw new ProfileError(`effects of "${id}" count class levels but it is not a class feature`);
  }
  if (
    effect.kind === 'speed-column' &&
    !owner?.progression.some((column) => column.id === effect.progressionId)
  ) {
    throw new ProfileError(
      `effects of "${id}" use the class table column "${effect.progressionId}", which its class lacks`,
    );
  }
}

/** Every effect belongs to a source of the profile, and only what its source can have. */
export function assertEffects(profile: RuleProfile, ids: ProfileIds): void {
  const classes = classOfSource(profile.classes);
  const others = new Set(
    [...profile.feats, ...profile.species.flatMap(sourcesOfSpecies)].map(({ id }) => id),
  );
  for (const { id, effects } of profile.effects) {
    const owner = classes.get(id);
    if (owner === undefined && !others.has(id)) {
      throw new ProfileError(
        `effects of "${id}" belong to no class feature, option, trait, lineage option or feat`,
      );
    }
    for (const effect of effects) {
      assertClassEffect(id, effect, owner);
      ids.all(`effects of "${id}"`, 'ability', effectAbilities(effect));
      if (effect.kind === 'skill-bonus') ids.all(`effects of "${id}"`, 'skill', effect.skillIds);
    }
  }
}

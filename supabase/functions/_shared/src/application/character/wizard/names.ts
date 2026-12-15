// Generated from src/application/character/wizard/names.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { GrammaticalGender } from '../../../domain/character/Character.ts';
import type { GenderedName, RuleProfile } from '../../../domain/rules/RuleProfile.ts';

/** The form of a name for the gender of the character; until it is picked, the official one of the SRD. */
export const genderedName = (name: GenderedName, gender: GrammaticalGender | null): string =>
  name[gender ?? 'masculine'];

type Named = { readonly id: string; readonly name: string };

/** What a subject reads as when it is none of the things of the profile: never the id itself. */
const UNKNOWN_SUBJECT = 'eso';

/**
 * The Spanish name of whatever an id refers to in the profile. A subject made of a feature and one
 * of its choices, such as `cleric-divine-order.order`, is named by the feature.
 */
export function nameOfSubject(
  profile: RuleProfile,
  subject: string,
  gender: GrammaticalGender | null,
): string {
  const id = subject.split('.')[0] as string;
  const tables: readonly (readonly Named[])[] = [
    profile.abilities,
    profile.skills,
    profile.languages,
    profile.items,
    profile.weapons,
    profile.armors,
    profile.itemCategories,
    profile.spells,
    profile.feats,
    profile.species.map((species) => ({
      id: species.id,
      name: genderedName(species.forms, gender),
    })),
    profile.backgrounds.map((background) => ({
      id: background.id,
      name: genderedName(background.forms, gender),
    })),
    profile.classes.map((klass) => ({ id: klass.id, name: genderedName(klass.name, gender) })),
    profile.species.flatMap(({ choices }) => choices),
    profile.species.flatMap(({ choices }) =>
      choices.filter((choice) => choice.kind === 'lineage').flatMap(({ options }) => options),
    ),
    profile.classes.flatMap(({ features }) => features),
    profile.classes.flatMap(({ features }) =>
      features.flatMap(({ choices }) =>
        choices.filter((choice) => choice.kind === 'options').flatMap(({ options }) => options),
      ),
    ),
  ];
  const found = tables.flatMap((table) => table.filter((entry) => entry.id === id)).at(0);
  return found === undefined ? UNKNOWN_SUBJECT : found.name;
}

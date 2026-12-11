import type { GrammaticalGender } from '../../../domain/character/Character';
import type { GenderedName, RuleProfile } from '../../../domain/rules/RuleProfile';
import { andList } from '../../compendium/format';
import { genderedName } from '../wizard/names';

/** What the interface says of a name the profile no longer has. */
export const LOST_NAME = 'algo que las brumas se llevaron';

export interface IdentitySource {
  readonly classes: readonly { readonly classId: string; readonly level: number }[];
  readonly speciesId: string;
  readonly backgroundId: string;
  readonly gender: GrammaticalGender;
}

export interface Identity {
  readonly level: number;
  /** "Guerrera · Humana · Soldado", in the gender of the character. */
  readonly line: string;
}

const formOf = (
  entries: readonly { readonly id: string; readonly form: GenderedName }[],
  id: string,
  gender: GrammaticalGender,
): string => {
  const found = entries.find((entry) => entry.id === id);
  return found === undefined ? LOST_NAME : genderedName(found.form, gender);
};

export function identityOf(source: IdentitySource, profile: RuleProfile): Identity {
  const { classes, speciesId, backgroundId, gender } = source;
  const classNames = profile.classes.map(({ id, name }) => ({ id, form: name }));
  const classLine = andList(classes.map(({ classId }) => formOf(classNames, classId, gender)));
  return {
    level: classes.reduce((total, { level }) => total + level, 0),
    line: [
      classLine,
      formOf(
        profile.species.map(({ id, forms }) => ({ id, form: forms })),
        speciesId,
        gender,
      ),
      formOf(
        profile.backgrounds.map(({ id, forms }) => ({ id, form: forms })),
        backgroundId,
        gender,
      ),
    ].join(' · '),
  };
}

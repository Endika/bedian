import type { Background, CharacterClass, ClassFeature } from './RuleProfile';

/** The tools a class gives by name, leaving out the ones it lets the person pick. */
export const classToolIds = (definition: Pick<CharacterClass, 'toolProficiencies'>): string[] =>
  definition.toolProficiencies.granted.flatMap((reference) =>
    'itemId' in reference ? [reference.itemId] : [],
  );

/** The tool a background gives: its own, or the one the person picked when the background lets them pick. */
export const backgroundToolIds = (
  { toolProficiency }: Pick<Background, 'toolProficiency'>,
  pickedId: string | null,
): string[] => {
  if ('itemId' in toolProficiency) return [toolProficiency.itemId];
  return pickedId === null ? [] : [pickedId];
};

/** The languages the features of a class give at or below a class level. */
export const featureLanguageIds = (
  features: readonly Pick<ClassFeature, 'level' | 'languageIds'>[],
  classLevel: number,
): string[] =>
  features.filter(({ level }) => level <= classLevel).flatMap(({ languageIds }) => languageIds);

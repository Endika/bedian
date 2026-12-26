// Generated from src/domain/rules/grants.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Background, CharacterClass, ClassFeature } from './RuleProfile.ts';

export const classToolIds = (definition: Pick<CharacterClass, 'toolProficiencies'>): string[] =>
  definition.toolProficiencies.granted.flatMap((reference) =>
    'itemId' in reference ? [reference.itemId] : [],
  );

/** The background's own, or the one picked when it lets the person pick. */
export const backgroundToolIds = (
  { toolProficiency }: Pick<Background, 'toolProficiency'>,
  pickedId: string | null,
): string[] => {
  if ('itemId' in toolProficiency) return [toolProficiency.itemId];
  return pickedId === null ? [] : [pickedId];
};

export const featureLanguageIds = (
  features: readonly Pick<ClassFeature, 'level' | 'languageIds'>[],
  classLevel: number,
): string[] =>
  features.filter(({ level }) => level <= classLevel).flatMap(({ languageIds }) => languageIds);

// Generated from src/domain/mechanics/srd/fighterFeatures.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character } from '../../character/Character.ts';
import type { FeatureUses } from '../../character/ClassFeatures.ts';
import type { RuleProfile } from '../../rules/RuleProfile.ts';

const FIGHTER = 'fighter';
/** The level that first gives Action Surge, and the one that gives its second use. */
const SURGE_LEVELS = [2, 17];

/** The features a fighter counts between rests: Second Wind by the class table, and Action Surge. */
export function fighterFeatures(
  { classes }: Pick<Character, 'classes'>,
  profile: Pick<RuleProfile, 'classes'>,
): FeatureUses[] {
  const level = classes.find(({ classId }) => classId === FIGHTER)?.level;
  const column = profile.classes
    .find(({ id }) => id === FIGHTER)
    ?.progression.find(({ id }) => id === 'second-wind');
  if (level === undefined || column === undefined) return [];
  const surges = SURGE_LEVELS.filter((from) => level >= from).length;
  return [
    { id: 'second-wind', max: column.values[level - 1] as number, healing: `1d10+${level}` },
    ...(surges === 0 ? [] : [{ id: 'action-surge', max: surges } as const]),
  ];
}

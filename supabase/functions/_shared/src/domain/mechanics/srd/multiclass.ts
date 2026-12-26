// Generated from src/domain/mechanics/srd/multiclass.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AbilityId, MulticlassClass, RuleProfile } from '../../rules/RuleProfile.ts';

export function multiclassEntry(profile: RuleProfile, classId: string): MulticlassClass {
  return profile.multiclassing.classes.find(
    (entry) => entry.classId === classId,
  ) as MulticlassClass;
}

/** All of the primary abilities or any one, as the table says. */
export function meetsMulticlassPrerequisite(
  profile: RuleProfile,
  classId: string,
  scores: ReadonlyMap<AbilityId, number>,
): boolean {
  const { prerequisite } = multiclassEntry(profile, classId);
  const reached = prerequisite.abilityIds.map(
    (abilityId) => (scores.get(abilityId) as number) >= profile.multiclassing.minimumScore,
  );
  return prerequisite.match === 'all' ? reached.every(Boolean) : reached.some(Boolean);
}

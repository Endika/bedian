// Generated from src/domain/mechanics/srd/multiclass.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AbilityId, MulticlassClass, RuleProfile } from '../../rules/RuleProfile.ts';

/** What multiclassing says about a class; the profile lists every class in it. */
export function multiclassEntry(profile: RuleProfile, classId: string): MulticlassClass {
  return profile.multiclassing.classes.find(
    (entry) => entry.classId === classId,
  ) as MulticlassClass;
}

/** Whether the scores reach the minimum of multiclassing in the primary abilities of a class, in all of them or in any one, as the table says. */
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

// Generated from src/domain/mechanics/srd/multiclass.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { UnmetPrerequisite } from '../../character/Advancement.ts';
import type { AbilityId, MulticlassClass, RuleProfile } from '../../rules/RuleProfile.ts';

export function multiclassEntry(profile: RuleProfile, classId: string): MulticlassClass {
  return profile.multiclassing.classes.find(
    (entry) => entry.classId === classId,
  ) as MulticlassClass;
}

/** All of the primary abilities or any one, as the table says; null when it is met. */
export function unmetPrerequisite(
  profile: RuleProfile,
  classId: string,
  scores: ReadonlyMap<AbilityId, number>,
): UnmetPrerequisite | null {
  const { abilityIds, match } = multiclassEntry(profile, classId).prerequisite;
  const minimum = profile.multiclassing.minimumScore;
  const short = abilityIds
    .map((abilityId) => ({ abilityId, score: scores.get(abilityId) as number }))
    .filter(({ score }) => score < minimum);
  const met = match === 'all' ? short.length === 0 : short.length < abilityIds.length;
  return met ? null : { classId, match, minimum, scores: short };
}

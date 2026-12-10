import type { MulticlassClass, RuleProfile } from '../../rules/RuleProfile';

/** What multiclassing says about a class; the profile lists every class in it. */
export function multiclassEntry(profile: RuleProfile, classId: string): MulticlassClass {
  return profile.multiclassing.classes.find(
    (entry) => entry.classId === classId,
  ) as MulticlassClass;
}

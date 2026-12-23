// Generated from src/domain/mechanics/srd/levelUp/classIssues.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { ClassAdvancementOption, LevelUpChoice } from '../../../character/Advancement.ts';
import { issue, issueIf, type ValidationIssue } from '../../../character/ValidationIssue.ts';
import { repeated } from '../../../shared/lists.ts';

export function subclassIssues(
  { subclasses, classId }: ClassAdvancementOption,
  { subclassId }: LevelUpChoice,
): ValidationIssue[] {
  if (subclasses.length === 0) {
    return subclassId === null ? [] : [issue('subclass-not-offered', subclassId)];
  }
  return issueIf(subclassId === null, 'subclass-required', classId);
}

function pickGroupIssues(
  group: { readonly count: number },
  offered: readonly string[],
  picks: readonly string[],
  count: string,
): ValidationIssue[] {
  return [
    ...issueIf(picks.length !== group.count, 'multiclass-choice-invalid', count),
    ...picks
      .filter((id) => !offered.includes(id))
      .map((id) => issue('multiclass-choice-invalid', id)),
    ...repeated(picks).map((id) => issue('multiclass-choice-invalid', id)),
  ];
}

export function multiclassIssues(
  { multiclass }: ClassAdvancementOption,
  chosen: LevelUpChoice['multiclass'],
): ValidationIssue[] {
  if (multiclass === null) {
    return [...chosen.skillIds, ...chosen.toolIds].map((id) =>
      issue('multiclass-choice-invalid', id),
    );
  }
  return [
    ...pickGroupIssues(multiclass.skills, multiclass.skills.skillIds, chosen.skillIds, 'skills'),
    ...pickGroupIssues(multiclass.tools, multiclass.tools.toolIds, chosen.toolIds, 'tools'),
  ];
}

export function hitPointIssues(
  { hitDie, classId }: ClassAdvancementOption,
  { hitPoints }: LevelUpChoice,
): ValidationIssue[] {
  return issueIf(
    hitPoints.kind === 'roll' &&
      !(Number.isInteger(hitPoints.value) && hitPoints.value >= 1 && hitPoints.value <= hitDie),
    'hit-points-roll-out-of-range',
    classId,
  );
}

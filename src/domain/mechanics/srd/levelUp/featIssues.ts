import type { FeatureChoiceRequest, FightingStyleSwap } from '../../../character/Advancement';
import { issue, issueIf, type ValidationIssue } from '../../../character/ValidationIssue';
import { featIncreaseIssues, featProblems, heldFeatIds } from '../featPicks';
import type { ChoiceOf } from '../featureRequests';
import { type Context, detailsOf, isAlternative, wrongCount } from './LevelUpContext';

export function featIssues(
  request: FeatureChoiceRequest,
  choice: ChoiceOf<'feat'>,
  picks: readonly string[],
  { resolved, scores, choice: levelUp }: Context,
): ValidationIssue[] {
  const [pick] = picks;
  if (picks.length !== 1 || isAlternative(choice, pick)) {
    return wrongCount(request, picks);
  }
  return resolved.profile.feats
    .filter(({ id }) => id === pick)
    .flatMap((feat) => [
      ...featProblems(feat, choice, {
        resolved,
        levelAfter: resolved.totalLevel + 1,
        scores,
        held: heldFeatIds(resolved),
        gaining: request.featureId,
      }).map((code) => issue(code, feat.id)),
      ...featIncreaseIssues(feat, detailsOf(levelUp.featDetails, feat.id).abilityIncreases, scores),
    ]);
}

/** What stops a fighting style feat being replaced by another feat of the category; a feat the profile lacks is reported when the character is resolved. */
export function swapIssues(
  { from, to }: FightingStyleSwap,
  { resolved, scores }: Context,
): ValidationIssue[] {
  const held = resolved.featSelections.some(
    ({ feat }) => feat.id === from && feat.category === 'fighting-style',
  );
  return [
    ...issueIf(!held, 'fighting-style-swap-invalid', from),
    ...resolved.profile.feats
      .filter(({ id }) => id === to)
      .flatMap((feat) =>
        featProblems(
          feat,
          { category: 'fighting-style', anyFeat: false },
          {
            resolved,
            levelAfter: resolved.totalLevel + 1,
            scores,
            held: heldFeatIds(resolved),
            gaining: null,
          },
        ).map((code) => issue(code, to)),
      ),
  ];
}

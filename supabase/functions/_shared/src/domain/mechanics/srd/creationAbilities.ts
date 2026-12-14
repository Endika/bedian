// Generated from src/domain/mechanics/srd/creationAbilities.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import {
  areValidDice,
  isPermutation,
  pointBuyCost,
  scoreOfDice,
} from '../../character/abilityScoreGeneration.ts';
import type { AbilityScoreMethod, Character } from '../../character/Character.ts';
import { issue, issueIf, type ValidationIssue } from '../../character/ValidationIssue.ts';
import type { AbilityId, Background, RuleProfile } from '../../rules/RuleProfile.ts';
import { byDescending } from '../../shared/lists.ts';
import { SCORE_MAX } from './abilityScores.ts';

const BACKGROUND_SHAPES: readonly string[] = ['2,1', '1,1,1'];

/** Whether the base scores are what the method of the draft gives: the array assigned, a point buy inside the budget, or the dice thrown. */
export function abilityScoreMethodIssues(
  method: AbilityScoreMethod,
  { baseAbilityScores }: Character,
  profile: RuleProfile,
): ValidationIssue[] {
  const { abilityScoreGeneration: generation } = profile;
  const entries = profile.abilities.map(({ id }) => [id, baseAbilityScores[id]] as const);
  const scores = entries.map(([, score]) => score);
  switch (method.kind) {
    case 'standard-array':
      return issueIf(
        !isPermutation(scores, generation.standardArray),
        'standard-array-not-assigned',
        'base',
      );
    case 'point-buy': {
      const costs = entries.map(([id, score]) => ({ id, cost: pointBuyCost([score], generation) }));
      const unpriced = costs.filter(({ cost }) => cost === null);
      const total = costs.reduce((sum, { cost }) => sum + Number(cost), 0);
      return [
        ...unpriced.map(({ id }) => issue('point-buy-score-out-of-range', id)),
        ...issueIf(
          unpriced.length === 0 && total > generation.pointBuy.budget,
          'point-buy-over-budget',
          String(total),
          generation.pointBuy.budget,
        ),
      ];
    }
    case 'rolled': {
      const { random } = generation;
      if (!areValidDice(random, method.dice)) {
        return [issue('rolled-dice-invalid', 'dice')];
      }
      return issueIf(
        !isPermutation(
          scores,
          method.dice.map((set) => scoreOfDice(set, random.keepHighest)),
        ),
        'rolled-scores-mismatch',
        'base',
      );
    }
  }
}

/** Whether the background raises the abilities it offers by +2 and +1 or +1, +1 and +1, none past 20. */
export function backgroundIncreaseIssues(
  { backgroundAbilityIncreases, baseAbilityScores }: Character,
  background: Background,
): ValidationIssue[] {
  const entries = Object.entries(backgroundAbilityIncreases) as [AbilityId, number][];
  const shape = entries
    .map(([, increase]) => increase)
    .sort(byDescending)
    .join();
  return [
    ...entries
      .filter(([id]) => !background.abilityOptions.includes(id))
      .map(([id]) => issue('background-increase-not-offered', id)),
    ...issueIf(!BACKGROUND_SHAPES.includes(shape), 'background-increase-invalid', background.id),
    ...entries
      .filter(([id, increase]) => baseAbilityScores[id] + increase > SCORE_MAX)
      .map(([id]) => issue('ability-score-above-maximum', id)),
  ];
}

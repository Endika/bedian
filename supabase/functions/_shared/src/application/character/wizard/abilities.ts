// Generated from src/application/character/wizard/abilities.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import {
  pointBuyCost,
  type RolledAbilityScores,
  rollAbilityScores,
} from '../../../domain/character/abilityScoreGeneration.ts';
import type { AbilityId, RuleProfile } from '../../../domain/rules/RuleProfile.ts';
import { seededRng } from '../../../domain/shared/seededRng.ts';
import { ABILITY_IDS, type ByAbility, type WizardDraft } from './draft.ts';

/** Always the same: they come from the draft's seed. */
export const rolledOf = (draft: WizardDraft, profile: RuleProfile): RolledAbilityScores =>
  rollAbilityScores(profile.abilityScoreGeneration.random, seededRng(draft.seed));

export function scoreValues(draft: WizardDraft, profile: RuleProfile): readonly number[] {
  switch (draft.method) {
    case 'standard-array':
      return profile.abilityScoreGeneration.standardArray;
    case 'rolled':
      return rolledOf(draft, profile).scores;
    case 'point-buy':
      return [];
  }
}

export function baseScores(draft: WizardDraft, profile: RuleProfile): ByAbility<number | null> {
  const values = scoreValues(draft, profile);
  return Object.fromEntries(
    ABILITY_IDS.map((id) => {
      if (draft.method === 'point-buy') return [id, draft.pointBuy[id]];
      const slot = draft.slots[id];
      return [id, slot === null ? null : (values[slot] as number)];
    }),
  ) as ByAbility<number | null>;
}

export interface PointBuyStatus {
  readonly budget: number;
  readonly spent: number;
  readonly remaining: number;
  readonly canRaise: ByAbility<boolean>;
  readonly canLower: ByAbility<boolean>;
}

const pointBuyScores = (profile: RuleProfile): number[] =>
  profile.abilityScoreGeneration.pointBuy.costs.map(({ score }) => score).sort((a, b) => a - b);

export const nextPointBuyScore = (profile: RuleProfile, score: number): number | null =>
  pointBuyScores(profile).find((candidate) => candidate > score) ?? null;

export const previousPointBuyScore = (profile: RuleProfile, score: number): number | null =>
  pointBuyScores(profile)
    .reverse()
    .find((candidate) => candidate < score) ?? null;

export function pointBuyStatus(draft: WizardDraft, profile: RuleProfile): PointBuyStatus {
  const generation = profile.abilityScoreGeneration;
  const scores = ABILITY_IDS.map((id) => draft.pointBuy[id]);
  const spent = pointBuyCost(scores, generation) as number;
  const budget = generation.pointBuy.budget;
  const costOf = (score: number) => pointBuyCost([score], generation) as number;
  const flags = (test: (id: AbilityId) => boolean) =>
    Object.fromEntries(ABILITY_IDS.map((id) => [id, test(id)])) as ByAbility<boolean>;
  return {
    budget,
    spent,
    remaining: budget - spent,
    canRaise: flags((id) => {
      const next = nextPointBuyScore(profile, draft.pointBuy[id]);
      return next !== null && spent - costOf(draft.pointBuy[id]) + costOf(next) <= budget;
    }),
    canLower: flags((id) => previousPointBuyScore(profile, draft.pointBuy[id]) !== null),
  };
}

/** Null for a class the profile has none for. */
export function suggestedSlots(
  classId: string | null,
  profile: RuleProfile,
): ByAbility<number | null> | null {
  const entry = profile.abilityScoreGeneration.standardArrayByClass.find(
    (candidate) => candidate.classId === classId,
  );
  if (entry === undefined) return null;
  const array = profile.abilityScoreGeneration.standardArray;
  return Object.fromEntries(
    ABILITY_IDS.map((id) => [id, array.indexOf(entry.scores[id])]),
  ) as ByAbility<number | null>;
}

export interface DieView {
  readonly value: number;
  readonly dropped: boolean;
}

export function diceView(dice: readonly number[], keepHighest: number): DieView[] {
  // Stable sort: among equal dice the earlier is dropped first.
  const order = dice.map((value, index) => ({ value, index })).sort((a, b) => a.value - b.value);
  const dropped = order.slice(0, dice.length - keepHighest).map(({ index }) => index);
  return dice.map((value, index) => ({ value, dropped: dropped.includes(index) }));
}

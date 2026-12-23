import type { AbilityId, RuleProfile } from '../../../../domain/rules/RuleProfile';
import { nextPointBuyScore, pointBuyStatus, previousPointBuyScore } from '../abilities';
import type { WizardDraft } from '../draft';

export function assignScore(
  draft: WizardDraft,
  abilityId: AbilityId,
  slot: number | null,
): WizardDraft {
  const slots = Object.fromEntries(
    Object.entries(draft.slots).map(([id, current]) => [
      id,
      slot !== null && current === slot ? null : current,
    ]),
  ) as WizardDraft['slots'];
  return { ...draft, slots: { ...slots, [abilityId]: slot } };
}

export function adjustPointBuy(
  draft: WizardDraft,
  abilityId: AbilityId,
  direction: 1 | -1,
  profile: RuleProfile,
): WizardDraft {
  const status = pointBuyStatus(draft, profile);
  const allowed = direction === 1 ? status.canRaise[abilityId] : status.canLower[abilityId];
  if (!allowed) return draft;
  const score = draft.pointBuy[abilityId];
  const next = (direction === 1 ? nextPointBuyScore : previousPointBuyScore)(
    profile,
    score,
  ) as number;
  return { ...draft, pointBuy: { ...draft.pointBuy, [abilityId]: next } };
}

export function setIncrease(
  draft: WizardDraft,
  which: 'plus-two' | 'plus-one',
  abilityId: AbilityId | null,
): WizardDraft {
  return which === 'plus-two'
    ? {
        ...draft,
        increasePlusTwo: abilityId,
        increasePlusOne: draft.increasePlusOne === abilityId ? null : draft.increasePlusOne,
      }
    : {
        ...draft,
        increasePlusOne: abilityId,
        increasePlusTwo: draft.increasePlusTwo === abilityId ? null : draft.increasePlusTwo,
      };
}

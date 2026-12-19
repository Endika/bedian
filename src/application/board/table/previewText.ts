import { type DistanceUnit, distanceText } from '../../../domain/campaign/distanceUnit';
import { PRONE_PREVIEW, provokeText, reachText } from '../../combat/combatTexts';
import type { MovePlan } from './planMove';

/** What the label of a route being carried says: what it costs, and that it does not reach or cannot be walked; null for no label. */
export function previewText(plan: MovePlan, unit: DistanceUnit): string | null {
  if (plan.kind === 'prone') return PRONE_PREVIEW;
  if (plan.kind === 'far') {
    const cost = distanceText(plan.cost, unit);
    return plan.left === undefined
      ? `${cost}: no te llega`
      : `${cost}: ${reachText(distanceText(plan.left, unit))}`;
  }
  if (plan.kind !== 'go' || plan.free) return null;
  const cost = distanceText(plan.cost, unit);
  return plan.provokes ? `${cost}: ${provokeText(plan.provokes)}` : cost;
}

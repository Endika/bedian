import type { BudgetScope } from './TextModel';

export type AiFailureKind = 'not_configured' | 'unavailable' | 'budget' | 'network' | 'retry';

export type AvailabilityError =
  'not_configured' | 'bridge_down' | 'unavailable' | 'out_of_budget' | 'network';

export type AiFailureInput = { error: string; scope?: BudgetScope | undefined };

/**
 * Tells apart an AI that is not set up here, one that cannot answer now, one that has spent its
 * budget, a request that never arrived and a failure of the moment, worth asking again.
 */
export function classifyAiFailure({ error }: AiFailureInput): AiFailureKind {
  switch (error) {
    case 'not_configured':
    case 'bridge_down':
      return 'not_configured';
    case 'unavailable':
      return 'unavailable';
    case 'out_of_budget':
      return 'budget';
    case 'network':
      return 'network';
    default:
      return 'retry';
  }
}

export const isMomentFailure = <E extends string>(
  error: E,
): error is Exclude<E, AvailabilityError> => classifyAiFailure({ error }) === 'retry';

// Generated from src/server/combat/featureUse.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { ClassFeature } from '../../domain/character/ClassFeatures.ts';
import type { AttackResult } from './attackPlan.ts';
import type { SheetChange } from './ports.ts';

/** A feature of a creature, with what it has spent of its counter. */
export type Own = ClassFeature & { spent: number };

/** What whoever uses a feature is told: the attack, when it makes one. */
export type FeatureResult = { attack?: AttackResult };

/** One use of the counter of a feature, or null for one that is not counted. */
export const useOf = ({ counter }: Own): SheetChange['use'] | null =>
  counter && { counterId: counter.id, max: counter.max };

/** The sheets that change: the one of who is healed and the one of who spends, which may be the same. */
export const sheetsOf = (
  characterId: string,
  healedSheet: SheetChange | null,
  use: SheetChange['use'] | null,
): SheetChange[] => {
  const spender = use ? { characterId, use } : null;
  if (healedSheet?.characterId === characterId) return [{ ...healedSheet, ...spender }];
  return [healedSheet, spender].filter((sheet) => sheet !== null);
};

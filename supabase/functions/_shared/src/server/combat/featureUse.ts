// Generated from src/server/combat/featureUse.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { ClassFeature } from '../../domain/character/ClassFeatures.ts';
import type { AttackResult } from './attackPlan.ts';
import type { SheetChange } from './ports.ts';
import type { SaveResult } from './saveResolution.ts';

export type Own = ClassFeature & { spent: number };

/** Down a chasm. */
export type FallResult = SaveResult & { feet: number };

/** `works`: whom it was done to did not save. `moved`: something gave way to a push. */
export type FeatureResult = {
  attack?: AttackResult;
  saves?: SaveResult[];
  works?: boolean;
  moved?: boolean;
  fall?: FallResult;
};

/** Null for a feature with no counter. */
export const useOf = ({ counter }: Own): SheetChange['use'] | null =>
  counter && { counterId: counter.id, max: counter.max };

/** The healed one's and the spender's, which may be the same. */
export const sheetsOf = (
  characterId: string,
  healedSheet: SheetChange | null,
  use: SheetChange['use'] | null,
): SheetChange[] => {
  const spender = use ? { characterId, use } : null;
  if (healedSheet?.characterId === characterId) return [{ ...healedSheet, ...spender }];
  return [healedSheet, spender].filter((sheet) => sheet !== null);
};

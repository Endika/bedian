// Generated from src/composition/concentration.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import {
  createServerConcentrations,
  type ServerConcentrationApi,
} from '../infrastructure/supabase/serverConcentrations.ts';
import type { BoardStore } from '../server/board/ports.ts';
import {
  type ConcentrationDeps,
  createConcentrationWatch,
  watchedBoards,
  watchedCombats,
} from '../server/combat/concentration.ts';
import { combatFor } from './ruleProfiles.ts';

/** Wherever a character can be hurt, its concentration is tested. */
export function composeConcentration(
  admin: ServerConcentrationApi,
  deps: Omit<ConcentrationDeps, 'store' | 'concentrations' | 'combatFor'> & { store: BoardStore },
) {
  const concentrations = createServerConcentrations(admin);
  const watch = createConcentrationWatch({ ...deps, concentrations, combatFor });
  return {
    concentrations,
    combats: watchedCombats(deps.combats, watch),
    store: watchedBoards(deps.store, watch),
  };
}

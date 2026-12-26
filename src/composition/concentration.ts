import {
  createServerConcentrations,
  type ServerConcentrationApi,
} from '../infrastructure/supabase/serverConcentrations';
import type { BoardStore } from '../server/board/ports';
import {
  type ConcentrationDeps,
  createConcentrationWatch,
  watchedBoards,
  watchedCombats,
} from '../server/combat/concentration';
import { combatFor } from './ruleProfiles';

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

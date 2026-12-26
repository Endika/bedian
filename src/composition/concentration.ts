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

/** The combats and the boards, wired the same way wherever a character can be hurt: what it concentrates on is put to the test. */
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

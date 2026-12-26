// Generated from src/composition/turnFlow.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import {
  createServerLastingEffects,
  type ServerLastingApi,
} from '../infrastructure/supabase/serverLastingEffects.ts';
import { createLastingEffects, type LastingDeps } from '../server/combat/lastingEffects.ts';
import { createTurnFlow } from '../server/combat/turnFlow.ts';

/** The turns of a combat, wired the same way whoever passes them: what the spells that are kept up do comes with them. */
export function composeTurnFlow(admin: ServerLastingApi, deps: Omit<LastingDeps, 'effects'>) {
  const lasting = createLastingEffects({ ...deps, effects: createServerLastingEffects(admin) });
  return createTurnFlow({ ...deps, lasting });
}

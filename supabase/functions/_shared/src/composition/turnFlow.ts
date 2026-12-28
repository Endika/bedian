// Generated from src/composition/turnFlow.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import {
  createServerLastingEffects,
  type ServerLastingApi,
} from '../infrastructure/supabase/serverLastingEffects.ts';
import { createTurnHarm } from '../server/combat/aftermath.ts';
import type { LastingDeps } from '../server/combat/lastingEffects.ts';
import { createTurnFlow } from '../server/combat/turnFlow.ts';

/** What kept up spells do comes with every turn passed, whoever passes it. */
export function composeTurnFlow(admin: ServerLastingApi, deps: Omit<LastingDeps, 'effects'>) {
  const lasting = createTurnHarm({ ...deps, effects: createServerLastingEffects(admin) });
  return createTurnFlow({ ...deps, lasting });
}

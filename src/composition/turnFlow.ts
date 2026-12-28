import {
  createServerLastingEffects,
  type ServerLastingApi,
} from '../infrastructure/supabase/serverLastingEffects';
import { createTurnHarm } from '../server/combat/aftermath';
import type { LastingDeps } from '../server/combat/lastingEffects';
import { createTurnFlow } from '../server/combat/turnFlow';

/** What kept up spells do comes with every turn passed, whoever passes it. */
export function composeTurnFlow(admin: ServerLastingApi, deps: Omit<LastingDeps, 'effects'>) {
  const lasting = createTurnHarm({ ...deps, effects: createServerLastingEffects(admin) });
  return createTurnFlow({ ...deps, lasting });
}

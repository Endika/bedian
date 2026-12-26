import {
  createServerLastingEffects,
  type ServerLastingApi,
} from '../infrastructure/supabase/serverLastingEffects';
import { createLastingEffects, type LastingDeps } from '../server/combat/lastingEffects';
import { createTurnFlow } from '../server/combat/turnFlow';

/** What kept up spells do comes with every turn passed, whoever passes it. */
export function composeTurnFlow(admin: ServerLastingApi, deps: Omit<LastingDeps, 'effects'>) {
  const lasting = createLastingEffects({ ...deps, effects: createServerLastingEffects(admin) });
  return createTurnFlow({ ...deps, lasting });
}

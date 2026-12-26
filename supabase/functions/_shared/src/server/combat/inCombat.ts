// Generated from src/server/combat/inCombat.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { CombatStore } from './ports.ts';

export const createInCombat =
  (combats: Pick<CombatStore, 'current'>) =>
  async (campaignId: string): Promise<boolean> =>
    (await combats.current(campaignId)) !== null;

// Generated from src/server/combat/inCombat.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { CombatStore } from './ports.ts';

/** Whether a campaign is in a combat: the townsfolk stand still while it lasts. */
export const createInCombat =
  (combats: Pick<CombatStore, 'current'>) =>
  async (campaignId: string): Promise<boolean> =>
    (await combats.current(campaignId)) !== null;

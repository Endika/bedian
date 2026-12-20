import type { CombatStore } from './ports';

/** Whether a campaign is in a combat: the townsfolk stand still while it lasts. */
export const createInCombat =
  (combats: Pick<CombatStore, 'current'>) =>
  async (campaignId: string): Promise<boolean> =>
    (await combats.current(campaignId)) !== null;

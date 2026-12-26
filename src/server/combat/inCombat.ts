import type { CombatStore } from './ports';

export const createInCombat =
  (combats: Pick<CombatStore, 'current'>) =>
  async (campaignId: string): Promise<boolean> =>
    (await combats.current(campaignId)) !== null;

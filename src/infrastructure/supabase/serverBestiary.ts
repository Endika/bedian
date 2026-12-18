import type { Bestiary } from '../../server/board/ports';
import type { RuleProfiles } from './serverSceneSource';

/** The bestiary of the rule profiles the server knows: the average hit points of a creature come from its stat block. */
export const createServerBestiary = (profiles: RuleProfiles): Bestiary => ({
  async averageHitPoints(profileId, monsterId) {
    const profile = await profiles.load(profileId);
    return profile?.monsters.find(({ id }) => id === monsterId)?.hitPoints.average ?? null;
  },
});

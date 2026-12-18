// Generated from src/infrastructure/supabase/serverBestiary.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Bestiary } from '../../server/board/ports.ts';
import type { RuleProfiles } from './serverSceneSource.ts';

/** The bestiary of the rule profiles the server knows: the average hit points of a creature come from its stat block. */
export const createServerBestiary = (profiles: RuleProfiles): Bestiary => ({
  async averageHitPoints(profileId, monsterId) {
    const profile = await profiles.load(profileId);
    return profile?.monsters.find(({ id }) => id === monsterId)?.hitPoints.average ?? null;
  },
});

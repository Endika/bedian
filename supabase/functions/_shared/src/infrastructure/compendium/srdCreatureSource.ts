// Generated from src/infrastructure/compendium/srdCreatureSource.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { loadMonsterIndex } from '../../content/srd-5.2/index.ts';
import type { CreatureSource } from '../../server/ai/dossierPorts.ts';
import { SRD_PROFILE_ID } from '../character/srdRuleProfiles.ts';

/** The monsters of the SRD for the profile that plays by it; the SRD is the only profile there is. */
export const createSrdCreatureSource = (load = loadMonsterIndex): CreatureSource => ({
  load: async (profileId) => (profileId === SRD_PROFILE_ID ? load() : null),
});

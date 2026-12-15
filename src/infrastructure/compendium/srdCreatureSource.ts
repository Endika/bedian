import { loadMonsterIndex } from '../../content/srd-5.2/index';
import type { CreatureSource } from '../../server/ai/dossierPorts';
import { SRD_PROFILE_ID } from '../character/srdRuleProfiles';

/** The monsters of the SRD for the profile that plays by it; the SRD is the only profile there is. */
export const createSrdCreatureSource = (load = loadMonsterIndex): CreatureSource => ({
  load: async (profileId) => (profileId === SRD_PROFILE_ID ? load() : null),
});

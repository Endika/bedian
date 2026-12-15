import type { CampaignWriter } from '../../application/campaign/dossier/CampaignWriter';
import { createSupabaseCampaignWriter } from '../supabase/supabaseCampaignWriter';
import { type BridgeGmDeps, createBridgeFunctions } from './bridgeGm';

/** The dossier drafted by the local bridge instead of the `gm` function. Dev only, as the bridge is. */
export const createBridgeCampaignWriter = (deps: BridgeGmDeps): CampaignWriter =>
  createSupabaseCampaignWriter({ functions: createBridgeFunctions(deps) });

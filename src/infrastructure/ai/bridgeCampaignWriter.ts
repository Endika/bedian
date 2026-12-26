import type { CampaignWriter } from '../../application/campaign/dossier/CampaignWriter';
import { createSupabaseCampaignWriter } from '../supabase/supabaseCampaignWriter';
import { type BridgeGmDeps, createBridgeFunctions } from './bridgeGm';

/** Dev only, as the bridge is. */
export const createBridgeCampaignWriter = (deps: BridgeGmDeps): CampaignWriter =>
  createSupabaseCampaignWriter({ functions: createBridgeFunctions(deps) });

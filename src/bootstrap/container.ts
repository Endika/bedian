import { appUrl, recoveryUrl } from '../application/navigation/paths';
import type { Services } from '../application/services';
import { createSrdCompendium } from '../infrastructure/compendium/srdCompendium';
import { createSupabaseApis } from '../infrastructure/supabase/client';
import { createSupabaseAccount } from '../infrastructure/supabase/supabaseAccount';
import { createSupabaseAuth } from '../infrastructure/supabase/supabaseAuth';
import { createUnconfiguredAccount, createUnconfiguredAuth } from '../infrastructure/unconfigured';

export type ServiceEnv = {
  VITE_SUPABASE_URL?: string | undefined;
  VITE_SUPABASE_ANON_KEY?: string | undefined;
  VITE_GOOGLE_AUTH?: string | undefined;
};

export function createServices(env: ServiceEnv, origin: string): Services {
  const compendium = createSrdCompendium();
  const url = env.VITE_SUPABASE_URL;
  const anonKey = env.VITE_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    return {
      auth: createUnconfiguredAuth(),
      account: createUnconfiguredAccount(),
      compendium,
      features: { accounts: false, googleSignIn: false },
    };
  }
  const apis = createSupabaseApis(url, anonKey);
  return {
    auth: createSupabaseAuth(apis.auth, appUrl(origin), recoveryUrl(origin)),
    account: createSupabaseAccount(apis.account),
    compendium,
    features: { accounts: true, googleSignIn: env.VITE_GOOGLE_AUTH === '1' },
  };
}

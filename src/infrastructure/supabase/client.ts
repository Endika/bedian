import { createClient } from '@supabase/supabase-js';
import type { SupabaseAccountApi } from './supabaseAccount';
import type { SupabaseAuthApi } from './supabaseAuth';

export function createSupabaseApis(
  url: string,
  anonKey: string,
): { auth: SupabaseAuthApi; account: SupabaseAccountApi } {
  const client = createClient(url, anonKey);
  return {
    auth: client.auth,
    account: {
      auth: client.auth,
      // The structural check against supabase-js's generic query builder exceeds the compiler depth limit.
      from: client.from.bind(client) as unknown as SupabaseAccountApi['from'],
      rpc: (fn) => client.rpc(fn),
    },
  };
}

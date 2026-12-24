import { createClient, type RealtimeChannel } from '@supabase/supabase-js';
import type { SupabaseAccountApi } from './supabaseAccount';
import type { SupabaseAssetsApi } from './supabaseAssets';
import type { SupabaseAuthApi } from './supabaseAuth';
import type { SupabaseBoardApi } from './supabaseBoard';
import type { SupabaseCampaignsApi } from './supabaseCampaigns';
import type { SupabaseCharactersApi } from './supabaseCharacters';
import type { SupabaseCombatApi } from './supabaseCombat';
import type { SupabaseCompanionApi } from './supabaseCompanionWriter';
import type { SupabaseCopilotApi } from './supabaseCopilot';
import type { SupabaseDiceApi } from './supabaseDice';
import type { SupabaseDossiersApi } from './supabaseDossiers';
import type { SupabaseEndingApi } from './supabaseEnding';
import type { SupabaseGameLogApi } from './supabaseGameLog';
import type { SupabaseGmApi } from './supabaseGm';
import type { SupabaseHomebrewApi } from './supabaseHomebrew';
import type { SupabaseMapsApi } from './supabaseMaps';
import type { SupabaseRestApi } from './supabaseRest';
import type { SupabaseSeatsApi } from './supabaseSeats';
import type { SupabaseSessionsApi } from './supabaseSessions';
import type { SupabaseTableApi } from './supabaseTableEvents';
import type { SupabaseTownsApi } from './supabaseTowns';
import type { SupabaseTurnApi } from './supabaseTurn';

export function createSupabaseApis(
  url: string,
  anonKey: string,
): {
  auth: SupabaseAuthApi;
  account: SupabaseAccountApi;
  characters: SupabaseCharactersApi;
  campaigns: SupabaseCampaignsApi;
  seats: SupabaseSeatsApi;
  dossiers: SupabaseDossiersApi;
  maps: SupabaseMapsApi;
  dice: SupabaseDiceApi;
  gameLog: SupabaseGameLogApi;
  board: SupabaseBoardApi;
  gm: SupabaseGmApi;
  copilot: SupabaseCopilotApi;
  companions: SupabaseCompanionApi;
  assets: SupabaseAssetsApi;
  tableEvents: SupabaseTableApi;
  turn: SupabaseTurnApi;
  combat: SupabaseCombatApi;
  homebrew: SupabaseHomebrewApi;
  sessions: SupabaseSessionsApi;
  ending: SupabaseEndingApi;
  towns: SupabaseTownsApi;
  rest: SupabaseRestApi;
  /** The JWT of the person signed in, or null. */
  accessToken(): Promise<string | null>;
} {
  const client = createClient(url, anonKey);
  return {
    accessToken: async () => (await client.auth.getSession()).data.session?.access_token ?? null,
    auth: client.auth,
    account: {
      auth: client.auth,
      // The structural check against supabase-js's generic query builder exceeds the compiler depth limit.
      from: client.from.bind(client) as unknown as SupabaseAccountApi['from'],
      functions: { invoke: (name, options) => client.functions.invoke(name, options) },
    },
    characters: {
      from: client.from.bind(client) as unknown as SupabaseCharactersApi['from'],
      rpc: client.rpc.bind(client) as unknown as SupabaseCharactersApi['rpc'],
    },
    campaigns: {
      rpc: client.rpc.bind(client) as unknown as SupabaseCampaignsApi['rpc'],
      from: client.from.bind(client) as unknown as SupabaseCampaignsApi['from'],
    },
    seats: {
      rpc: client.rpc.bind(client) as unknown as SupabaseSeatsApi['rpc'],
    },
    dossiers: {
      from: client.from.bind(client) as unknown as SupabaseDossiersApi['from'],
      rpc: client.rpc.bind(client) as unknown as SupabaseDossiersApi['rpc'],
    },
    maps: {
      from: client.from.bind(client) as unknown as SupabaseMapsApi['from'],
    },
    dice: {
      functions: { invoke: (name, options) => client.functions.invoke(name, options) },
      rpc: client.rpc.bind(client) as unknown as SupabaseDiceApi['rpc'],
      from: client.from.bind(client) as unknown as SupabaseDiceApi['from'],
    },
    gameLog: {
      functions: { invoke: (name, options) => client.functions.invoke(name, options) },
      rpc: (fn) => client.rpc(fn),
      from: client.from.bind(client) as unknown as SupabaseGameLogApi['from'],
    },
    board: {
      functions: { invoke: (name, options) => client.functions.invoke(name, options) },
      rpc: client.rpc.bind(client) as unknown as SupabaseBoardApi['rpc'],
      from: client.from.bind(client) as unknown as SupabaseBoardApi['from'],
    },
    gm: {
      functions: { invoke: (name, options) => client.functions.invoke(name, options) },
    },
    copilot: {
      functions: { invoke: (name, options) => client.functions.invoke(name, options) },
      rpc: client.rpc.bind(client) as unknown as SupabaseCopilotApi['rpc'],
      from: client.from.bind(client) as unknown as SupabaseCopilotApi['from'],
    },
    companions: {
      functions: { invoke: (name, options) => client.functions.invoke(name, options) },
      rpc: client.rpc.bind(client) as unknown as SupabaseCompanionApi['rpc'],
    },
    assets: {
      functions: { invoke: (name, options) => client.functions.invoke(name, options) },
      rpc: (fn) => client.rpc(fn),
    },
    turn: {
      functions: { invoke: (name, options) => client.functions.invoke(name, options) },
      rpc: client.rpc.bind(client) as unknown as SupabaseTurnApi['rpc'],
      from: client.from.bind(client) as unknown as SupabaseTurnApi['from'],
    },
    combat: {
      functions: { invoke: (name, options) => client.functions.invoke(name, options) },
    },
    rest: {
      functions: { invoke: (name, options) => client.functions.invoke(name, options) },
    },
    homebrew: {
      rpc: client.rpc.bind(client) as unknown as SupabaseHomebrewApi['rpc'],
      from: client.from.bind(client) as unknown as SupabaseHomebrewApi['from'],
    },
    sessions: {
      functions: { invoke: (name, options) => client.functions.invoke(name, options) },
      rpc: client.rpc.bind(client) as unknown as SupabaseSessionsApi['rpc'],
      from: client.from.bind(client) as unknown as SupabaseSessionsApi['from'],
    },
    towns: {
      from: client.from.bind(client) as unknown as SupabaseTownsApi['from'],
      rpc: client.rpc.bind(client) as unknown as SupabaseTownsApi['rpc'],
    },
    ending: { rpc: client.rpc.bind(client) as unknown as SupabaseEndingApi['rpc'] },
    tableEvents: {
      channel: (topic, options) =>
        client.channel(topic, options) as unknown as ReturnType<SupabaseTableApi['channel']>,
      removeChannel: (channel) => client.removeChannel(channel as unknown as RealtimeChannel),
    },
  };
}

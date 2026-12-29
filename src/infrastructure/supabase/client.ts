import {
  createClient,
  type FunctionInvokeOptions,
  type RealtimeChannel,
} from '@supabase/supabase-js';
import type { Recorder } from '../../application/feedback/recorder';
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
import type { SupabaseFeedbackApi } from './supabaseFeedback';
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
  watch: Recorder['watch'],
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
  feedback: SupabaseFeedbackApi;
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
  accessToken(): Promise<string | null>;
} {
  const client = createClient(url, anonKey, {
    global: { fetch: watch((...args) => fetch(...args)) },
  });
  // Checking against supabase-js's generic query builder exceeds the compiler's depth limit, so these are cast.
  const from = <From>(): From => client.from.bind(client) as unknown as From;
  const rpc = <Rpc>(): Rpc => client.rpc.bind(client) as unknown as Rpc;
  const functions = {
    invoke: (name: string, options: FunctionInvokeOptions) =>
      client.functions.invoke(name, options),
  };
  return {
    accessToken: async () => (await client.auth.getSession()).data.session?.access_token ?? null,
    auth: client.auth,
    account: {
      auth: client.auth,
      from: from(),
      functions,
    },
    characters: {
      from: from(),
      rpc: rpc(),
    },
    campaigns: {
      rpc: rpc(),
      from: from(),
    },
    seats: {
      rpc: rpc(),
    },
    dossiers: {
      from: from(),
      rpc: rpc(),
    },
    maps: {
      from: from(),
    },
    dice: {
      functions,
      rpc: rpc(),
      from: from(),
    },
    gameLog: {
      functions,
      rpc: (fn) => client.rpc(fn),
      from: from(),
    },
    board: {
      functions,
      rpc: rpc(),
      from: from(),
    },
    feedback: {
      rpc: rpc(),
      from: from(),
    },
    gm: {
      functions,
    },
    copilot: {
      functions,
      rpc: rpc(),
      from: from(),
    },
    companions: {
      functions,
      rpc: rpc(),
    },
    assets: {
      functions,
      rpc: (fn) => client.rpc(fn),
    },
    turn: {
      functions,
      rpc: rpc(),
      from: from(),
    },
    combat: {
      functions,
    },
    rest: {
      functions,
    },
    homebrew: {
      rpc: rpc(),
      from: from(),
    },
    sessions: {
      functions,
      rpc: rpc(),
      from: from(),
    },
    towns: {
      from: from(),
      rpc: rpc(),
    },
    ending: { rpc: rpc() },
    tableEvents: {
      channel: (topic, options) =>
        client.channel(topic, options) as unknown as ReturnType<SupabaseTableApi['channel']>,
      removeChannel: (channel) => client.removeChannel(channel as unknown as RealtimeChannel),
    },
  };
}

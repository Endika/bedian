import type { SupabaseAccountApi } from '../../src/infrastructure/supabase/supabaseAccount';
import type { SupabaseAuthApi } from '../../src/infrastructure/supabase/supabaseAuth';
import type {
  CampaignRow,
  CampaignSummaryRow,
  CreatedCampaignRow,
  ExportedCampaignRow,
  SettingsRow,
  SupabaseCampaignsApi,
} from '../../src/infrastructure/supabase/supabaseCampaigns';
import type {
  CharacterRow,
  SupabaseCharactersApi,
} from '../../src/infrastructure/supabase/supabaseCharacters';
import type {
  MapRow,
  OutlineRow,
  SupabaseMapsApi,
} from '../../src/infrastructure/supabase/supabaseMaps';
import type {
  CastableRow,
  ExportedSeatRow,
  SeatRow,
  SupabaseSeatsApi,
} from '../../src/infrastructure/supabase/supabaseSeats';

type AuthSession = { user: { id: string; email?: string | undefined } };
type Reply = { data?: { session: AuthSession | null }; error?: unknown } | { throws: unknown };

async function settle<T extends object>(reply: Reply | undefined, fallback: T) {
  if (reply && 'throws' in reply) throw reply.throws;
  return { ...fallback, ...reply };
}

export type FakeAuthApi = SupabaseAuthApi & {
  calls: { method: string; args: unknown }[];
  emit(session: AuthSession | null, event?: string): void;
  unsubscribed(): number;
};

export function createFakeAuthApi(
  replies: {
    signIn?: Reply;
    signUp?: Reply;
    oauth?: Reply;
    signOut?: Reply;
    reset?: Reply;
    update?: Reply;
  } = {},
): FakeAuthApi {
  const calls: { method: string; args: unknown }[] = [];
  const listeners: ((event: string, session: AuthSession | null) => void)[] = [];
  let unsubscribed = 0;
  return {
    calls,
    emit(session, event = 'SIGNED_IN') {
      for (const listener of listeners) listener(event, session);
    },
    unsubscribed: () => unsubscribed,
    signInWithPassword(args) {
      calls.push({ method: 'signInWithPassword', args });
      return settle(replies.signIn, { data: { session: null }, error: null });
    },
    signUp(args) {
      calls.push({ method: 'signUp', args });
      return settle(replies.signUp, { data: { session: null }, error: null });
    },
    signInWithOAuth(args) {
      calls.push({ method: 'signInWithOAuth', args });
      return settle(replies.oauth, { error: null });
    },
    signOut() {
      calls.push({ method: 'signOut', args: undefined });
      return settle(replies.signOut, { error: null });
    },
    resetPasswordForEmail(email, options) {
      calls.push({ method: 'resetPasswordForEmail', args: { email, options } });
      return settle(replies.reset, { error: null });
    },
    updateUser(attributes) {
      calls.push({ method: 'updateUser', args: attributes });
      return settle(replies.update, { error: null });
    },
    onAuthStateChange(callback) {
      listeners.push(callback);
      return {
        data: {
          subscription: {
            unsubscribe: () => {
              unsubscribed += 1;
            },
          },
        },
      };
    },
  };
}

type Row = { display_name: string; created_at: string };
type DieRow = { die_color: string | null };
type AccountReplies = {
  user?: { id: string; email?: string | undefined } | null;
  userError?: unknown;
  getUserThrows?: unknown;
  row?: Row | null;
  dieRow?: DieRow | null;
  selectError?: unknown;
  selectThrows?: unknown;
  updateError?: unknown;
  invokeError?: unknown;
  invokeThrows?: unknown;
  signOutThrows?: unknown;
};

export type FakeAccountApi = SupabaseAccountApi & { calls: { method: string; args: unknown }[] };

export function createFakeAccountApi(replies: AccountReplies = {}): FakeAccountApi {
  const calls: { method: string; args: unknown }[] = [];
  return {
    calls,
    auth: {
      async getUser() {
        calls.push({ method: 'getUser', args: undefined });
        if (replies.getUserThrows) throw replies.getUserThrows;
        return { data: { user: replies.user ?? null }, error: replies.userError ?? null };
      },
      async signOut(options) {
        calls.push({ method: 'signOut', args: options });
        if (replies.signOutThrows) throw replies.signOutThrows;
        return { error: null };
      },
    },
    from(table) {
      return {
        select(columns: string) {
          return {
            eq(column: string, value: string) {
              return {
                async maybeSingle() {
                  calls.push({ method: 'select', args: { table, columns, column, value } });
                  if (replies.selectThrows) throw replies.selectThrows;
                  const data = columns === 'die_color' ? replies.dieRow : replies.row;
                  return { data: data ?? null, error: replies.selectError ?? null };
                },
              };
            },
          };
        },
        update(values) {
          return {
            async eq(column, value) {
              calls.push({ method: 'update', args: { table, values, column, value } });
              return { error: replies.updateError ?? null };
            },
          };
        },
      } as ReturnType<SupabaseAccountApi['from']>;
    },
    functions: {
      async invoke(name, options) {
        calls.push({ method: 'invoke', args: { name, options } });
        if (replies.invokeThrows) throw replies.invokeThrows;
        return { error: replies.invokeError ?? null };
      },
    },
  };
}

type CharacterReplies = {
  rows?: CharacterRow[] | null;
  row?: CharacterRow | null;
  selectError?: unknown;
  selectThrows?: unknown;
  inserted?: { updated_at: string } | null;
  insertError?: unknown;
  updated?: { updated_at: string }[] | null;
  updateError?: unknown;
  deleted?: { id: string }[] | null;
  deleteError?: unknown;
  /** What `party_character` answers. */
  party?: Omit<NonNullable<CharacterReplies['row']>, 'created_at'>[] | null;
  /** What `character_portrait` answers. */
  portrait?: string | null;
};

export type FakeCharactersApi = SupabaseCharactersApi & {
  calls: { method: string; args: unknown }[];
};

export function createFakeCharactersApi(replies: CharacterReplies = {}): FakeCharactersApi {
  const calls: { method: string; args: unknown }[] = [];
  const record = (method: string, args: unknown) => calls.push({ method, args });
  return {
    calls,
    rpc: ((fn: string, args: unknown) => {
      record('rpc', { fn, args });
      if (replies.selectThrows) throw replies.selectThrows;
      const data =
        fn === 'character_portrait' ? (replies.portrait ?? null) : (replies.party ?? null);
      return Promise.resolve({ data, error: replies.selectError ?? null });
    }) as FakeCharactersApi['rpc'],
    from(table) {
      return {
        select(columns) {
          return {
            async order(column, options) {
              record('list', { table, columns, column, options });
              if (replies.selectThrows) throw replies.selectThrows;
              return { data: replies.rows ?? null, error: replies.selectError ?? null };
            },
            eq(column, value) {
              return {
                async maybeSingle() {
                  record('get', { table, columns, column, value });
                  if (replies.selectThrows) throw replies.selectThrows;
                  return { data: replies.row ?? null, error: replies.selectError ?? null };
                },
              };
            },
          };
        },
        insert(values) {
          return {
            select(columns) {
              return {
                async single() {
                  record('insert', { table, values, columns });
                  return { data: replies.inserted ?? null, error: replies.insertError ?? null };
                },
              };
            },
          };
        },
        update(values) {
          return {
            eq(idColumn, id) {
              return {
                eq(versionColumn, version) {
                  return {
                    async select(columns) {
                      record('update', {
                        table,
                        values,
                        idColumn,
                        id,
                        versionColumn,
                        version,
                        columns,
                      });
                      return { data: replies.updated ?? null, error: replies.updateError ?? null };
                    },
                  };
                },
              };
            },
          };
        },
        delete() {
          return {
            eq(column, value) {
              return {
                async select(columns) {
                  record('delete', { table, column, value, columns });
                  return { data: replies.deleted ?? null, error: replies.deleteError ?? null };
                },
              };
            },
          };
        },
      };
    },
  };
}

type CampaignReplies = {
  /** What `list_my_campaigns` answers with. */
  summaries?: CampaignSummaryRow[] | null;
  /** What a campaign insert gives back. */
  created?: CreatedCampaignRow | null;
  insertError?: unknown;
  insertThrows?: unknown;
  rows?: ExportedCampaignRow[] | null;
  /** The answer to the settings read; null is a table the person cannot see. */
  settings?: SettingsRow | null;
  /** What `set_physical_dice` answers with. */
  physical?: boolean | null;
  /** What `is_campaign_gm` answers with. */
  gm?: boolean | null;
  selectError?: unknown;
  selectThrows?: unknown;
  sandbox?: CampaignRow | null;
  rpcError?: unknown;
  rpcThrows?: unknown;
};

export type FakeCampaignsApi = SupabaseCampaignsApi & {
  calls: { method: string; args: unknown }[];
};

export function createFakeCampaignsApi(replies: CampaignReplies = {}): FakeCampaignsApi {
  const calls: { method: string; args: unknown }[] = [];
  const rpc = async (fn: string, args?: unknown) => {
    calls.push({ method: 'rpc', args: { fn, args } });
    if (replies.rpcThrows) throw replies.rpcThrows;
    const data =
      fn === 'ensure_sandbox'
        ? replies.sandbox
        : fn === 'list_my_campaigns'
          ? replies.summaries
          : fn === 'set_physical_dice'
            ? replies.physical
            : fn === 'is_campaign_gm'
              ? replies.gm
              : fn === 'set_campaign_settings'
                ? {}
                : replies.rows;
    return { data: data ?? null, error: replies.rpcError ?? null };
  };
  const from = (table: string) => ({
    insert: (row: unknown) => ({
      select: (columns: string) => ({
        async single() {
          calls.push({ method: 'insert', args: { table, row, columns } });
          if (replies.insertThrows) throw replies.insertThrows;
          return { data: replies.created ?? null, error: replies.insertError ?? null };
        },
      }),
    }),
    select: (columns: string) => ({
      eq: (column: string, value: string) => ({
        async maybeSingle() {
          calls.push({ method: 'select', args: { table, columns, column, value } });
          if (replies.selectThrows) throw replies.selectThrows;
          return { data: replies.settings ?? null, error: replies.selectError ?? null };
        },
      }),
    }),
  });
  return {
    calls,
    rpc: rpc as SupabaseCampaignsApi['rpc'],
    from: from as unknown as SupabaseCampaignsApi['from'],
  };
}

type MapReplies = {
  rows?: MapRow[] | null;
  outlineRows?: OutlineRow[] | null;
  row?: MapRow | null;
  selectError?: unknown;
  selectThrows?: unknown;
  inserted?: { updated_at: string } | null;
  insertError?: unknown;
  updated?: { updated_at: string }[] | null;
  updateError?: unknown;
  deleted?: { id: string }[] | null;
  deleteError?: unknown;
};

export type FakeMapsApi = SupabaseMapsApi & {
  calls: { method: string; args: unknown }[];
};

export function createFakeMapsApi(replies: MapReplies = {}): FakeMapsApi {
  const calls: { method: string; args: unknown }[] = [];
  const record = (method: string, args: unknown) => calls.push({ method, args });
  return {
    calls,
    from(table) {
      return {
        select(columns: string) {
          return {
            async order(column: 'updated_at', options: { ascending: false }) {
              const outline = columns.startsWith('id, name, updated_at');
              record(outline ? 'outline' : 'list', { table, columns, column, options });
              if (replies.selectThrows) throw replies.selectThrows;
              const data = outline ? replies.outlineRows : replies.rows;
              return { data: (data ?? null) as never, error: replies.selectError ?? null };
            },
            eq(column, value) {
              return {
                async maybeSingle() {
                  record('get', { table, columns, column, value });
                  if (replies.selectThrows) throw replies.selectThrows;
                  return { data: replies.row ?? null, error: replies.selectError ?? null };
                },
              };
            },
          };
        },
        insert(values) {
          return {
            select(columns) {
              return {
                async single() {
                  record('insert', { table, values, columns });
                  return { data: replies.inserted ?? null, error: replies.insertError ?? null };
                },
              };
            },
          };
        },
        update(values) {
          return {
            eq(idColumn, id) {
              return {
                eq(versionColumn, version) {
                  return {
                    async select(columns) {
                      record('update', {
                        table,
                        values,
                        idColumn,
                        id,
                        versionColumn,
                        version,
                        columns,
                      });
                      return { data: replies.updated ?? null, error: replies.updateError ?? null };
                    },
                  };
                },
              };
            },
          };
        },
        delete() {
          return {
            eq(column, value) {
              return {
                async select(columns) {
                  record('delete', { table, column, value, columns });
                  return { data: replies.deleted ?? null, error: replies.deleteError ?? null };
                },
              };
            },
          };
        },
      };
    },
  };
}

type SeatReplies = {
  seats?: SeatRow[] | null;
  exported?: ExportedSeatRow[] | null;
  castable?: CastableRow[] | null;
  /** What the functions that answer with one text give: an id or a token. */
  text?: string | null;
  rpcError?: unknown;
  rpcThrows?: unknown;
};

export type FakeSeatsApi = SupabaseSeatsApi & {
  calls: { fn: string; args: unknown }[];
};

export function createFakeSeatsApi(replies: SeatReplies = {}): FakeSeatsApi {
  const calls: { fn: string; args: unknown }[] = [];
  const rpc = async (fn: string, args?: unknown) => {
    calls.push({ fn, args });
    if (replies.rpcThrows) throw replies.rpcThrows;
    const data =
      fn === 'list_seats'
        ? replies.seats
        : fn === 'export_seats'
          ? replies.exported
          : fn === 'list_castable_characters'
            ? replies.castable
            : fn === 'add_seat' || fn === 'create_invite' || fn === 'accept_invite'
              ? replies.text
              : {};
    return { data: data ?? null, error: replies.rpcError ?? null };
  };
  return { calls, rpc: rpc as SupabaseSeatsApi['rpc'] };
}

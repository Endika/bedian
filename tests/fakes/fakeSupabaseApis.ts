import type { SupabaseAccountApi } from '../../src/infrastructure/supabase/supabaseAccount';
import type { SupabaseAuthApi } from '../../src/infrastructure/supabase/supabaseAuth';

type AuthSession = { user: { id: string; email?: string | undefined } };
type Reply = { data?: { session: AuthSession | null }; error?: unknown } | { throws: unknown };

async function settle<T extends object>(reply: Reply | undefined, fallback: T) {
  if (reply && 'throws' in reply) throw reply.throws;
  return { ...fallback, ...reply };
}

export type FakeAuthApi = SupabaseAuthApi & {
  calls: { method: string; args: unknown }[];
  emit(session: AuthSession | null): void;
  unsubscribed(): number;
};

export function createFakeAuthApi(
  replies: { signIn?: Reply; signUp?: Reply; oauth?: Reply; signOut?: Reply } = {},
): FakeAuthApi {
  const calls: { method: string; args: unknown }[] = [];
  let listener: ((event: string, session: AuthSession | null) => void) | null = null;
  let unsubscribed = 0;
  return {
    calls,
    emit: (session) => listener?.('SIGNED_IN', session),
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
    onAuthStateChange(callback) {
      listener = callback;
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
type AccountReplies = {
  user?: { id: string; email?: string | undefined } | null;
  userError?: unknown;
  getUserThrows?: unknown;
  row?: Row | null;
  selectError?: unknown;
  selectThrows?: unknown;
  updateError?: unknown;
  rpcError?: unknown;
  rpcThrows?: unknown;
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
        select(columns) {
          return {
            eq(column, value) {
              return {
                async maybeSingle() {
                  calls.push({ method: 'select', args: { table, columns, column, value } });
                  if (replies.selectThrows) throw replies.selectThrows;
                  return { data: replies.row ?? null, error: replies.selectError ?? null };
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
      };
    },
    async rpc(fn) {
      calls.push({ method: 'rpc', args: fn });
      if (replies.rpcThrows) throw replies.rpcThrows;
      return { error: replies.rpcError ?? null };
    },
  };
}

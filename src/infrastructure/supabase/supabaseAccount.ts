import type {
  AccountGateway,
  ExportResult,
  ProfileResult,
  Result,
} from '../../application/account/AccountGateway';
import { attempt as attemptOf, failure as failureOf, mapNetworkError } from './errors';
import { mapFunctionError } from './functionErrors';

type ProfileRow = { display_name: string; created_at: string; die_color: string | null };

export type SupabaseAccountApi = {
  auth: {
    getUser(): PromiseLike<{
      data: { user: { id: string; email?: string | undefined } | null };
      error: unknown;
    }>;
    signOut(options: { scope: 'local' }): PromiseLike<{ error: unknown }>;
  };
  from(table: 'profiles'): {
    select(columns: 'display_name, created_at, die_color'): {
      eq(
        column: 'id',
        value: string,
      ): { maybeSingle(): PromiseLike<{ data: ProfileRow | null; error: unknown }> };
    };
    update(values: { display_name: string } | { die_color: string | null }): {
      eq(column: 'id', value: string): PromiseLike<{ error: unknown }>;
    };
  };
  functions: {
    invoke(
      name: 'assets/delete-account',
      options: { body: Record<string, never> },
    ): PromiseLike<{
      error: unknown;
    }>;
  };
};

const failure = (error: unknown) => failureOf(error, mapNetworkError);
const attempt = <T>(run: () => Promise<T>) => attemptOf(run, mapNetworkError);

export function createSupabaseAccount(api: SupabaseAccountApi): AccountGateway {
  const getProfile = (userId: string): Promise<ProfileResult> =>
    attempt(async () => {
      const { data, error } = await api
        .from('profiles')
        .select('display_name, created_at, die_color')
        .eq('id', userId)
        .maybeSingle();
      if (error || !data) return failure(error);
      const { display_name: displayName, created_at: createdAt, die_color: dieColor } = data;
      return { ok: true, profile: { displayName, createdAt, dieColor } };
    });

  return {
    getProfile,

    updateDisplayName: (userId, displayName): Promise<Result> =>
      attempt(async () => {
        const { error } = await api
          .from('profiles')
          .update({ display_name: displayName })
          .eq('id', userId);
        return error ? failure(error) : { ok: true };
      }),

    updateDieColor: (userId, dieColor): Promise<Result> =>
      attempt(async () => {
        const { error } = await api
          .from('profiles')
          .update({ die_color: dieColor })
          .eq('id', userId);
        return error ? failure(error) : { ok: true };
      }),

    deleteOwnAccount: (): Promise<Result> =>
      attempt(async () => {
        const { error } = await api.functions.invoke('assets/delete-account', { body: {} });
        if (error) return { ok: false, error: await mapFunctionError(error) };
        try {
          await api.auth.signOut({ scope: 'local' });
        } catch {
          // The account is already gone; a failed local sign-out must not report a failure.
        }
        return { ok: true };
      }),

    exportOwnData: (): Promise<ExportResult> =>
      attempt(async () => {
        const { data, error } = await api.auth.getUser();
        if (error || !data.user) return failure(error);
        const found = await getProfile(data.user.id);
        if (!found.ok) return found;
        return {
          ok: true,
          data: {
            userId: data.user.id,
            email: data.user.email ?? '',
            ...found.profile,
          },
        };
      }),
  };
}

import type {
  AccountGateway,
  DieColorResult,
  ExportResult,
  ProfileResult,
  Result,
} from '../../application/account/AccountGateway';
import { attempt as attemptOf, failure as failureOf, mapNetworkError } from './errors';
import { mapFunctionError } from './functionErrors';

type ProfileRow = { display_name: string; created_at: string };

export type SupabaseAccountApi = {
  auth: {
    getUser(): PromiseLike<{
      data: { user: { id: string; email?: string | undefined } | null };
      error: unknown;
    }>;
    signOut(options: { scope: 'local' }): PromiseLike<{ error: unknown }>;
  };
  from(table: 'profiles'): {
    select(columns: 'display_name, created_at'): {
      eq(
        column: 'id',
        value: string,
      ): { maybeSingle(): PromiseLike<{ data: ProfileRow | null; error: unknown }> };
    };
    select(columns: 'die_color'): {
      eq(
        column: 'id',
        value: string,
      ): {
        maybeSingle(): PromiseLike<{ data: { die_color: string | null } | null; error: unknown }>;
      };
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
        .select('display_name, created_at')
        .eq('id', userId)
        .maybeSingle();
      if (error || !data) return failure(error);
      return { ok: true, profile: { displayName: data.display_name, createdAt: data.created_at } };
    });

  const readDieColor = (userId: string): Promise<DieColorResult> =>
    attempt(async () => {
      const { data, error } = await api
        .from('profiles')
        .select('die_color')
        .eq('id', userId)
        .maybeSingle();
      if (error || !data) return failure(error);
      return { ok: true, dieColor: data.die_color };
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

    getDieColor: readDieColor,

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
        const profile = await getProfile(data.user.id);
        if (!profile.ok) return profile;
        // Read apart and best effort: the export of the rest of the data does not depend on the colour.
        const color = await readDieColor(data.user.id);
        return {
          ok: true,
          data: {
            userId: data.user.id,
            email: data.user.email ?? '',
            displayName: profile.profile.displayName,
            createdAt: profile.profile.createdAt,
            dieColor: color.ok ? color.dieColor : null,
          },
        };
      }),
  };
}

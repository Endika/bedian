import type {
  RulingRow,
  ServerHomebrewApi,
} from '../../../src/infrastructure/supabase/serverHomebrewTables';

/** What a table decided, as the database answers it; `asked` says what was looked up. */
export function homebrewApi({
  rulings = [] as RulingRow[] | null,
  gmMode = 'humano' as string | null,
  failing = null as 'homebrew_rulings' | 'campaigns' | null,
} = {}) {
  const asked: unknown[] = [];
  const answer = <T>(table: string, data: T) => {
    const error = failing === table ? { code: '500' } : null;
    return { data, error };
  };
  const api = {
    from: (table: string) => ({
      select: (columns: string) => ({
        eq: (column: string, value: string) => ({
          in: async (other: string, ids: readonly string[]) => {
            asked.push([table, columns, column, value, other, ids]);
            return answer(table, rulings);
          },
          maybeSingle: async () => {
            asked.push([table, columns, column, value]);
            return answer(table, gmMode === null ? null : { gm_mode: gmMode });
          },
        }),
      }),
    }),
  } as unknown as ServerHomebrewApi;
  return { api, asked };
}

// Generated from src/server/combat/blows.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import type { LoadedBoard } from '../board/ports.ts';
import type { Plan } from './actContext.ts';
import type { Fighter, Fighters, SheetChange, TokenChange } from './ports.ts';

/** An attack always says the hit points it leaves. */
const changed = (token: BoardToken, change: TokenChange): BoardToken => ({
  ...token,
  hpCurrent: change.hpCurrent as number,
  conditions: change.conditions ?? token.conditions,
  deathSaves: {
    successes: change.deathSuccesses ?? token.deathSaves.successes,
    failures: change.deathFailures ?? token.deathSaves.failures,
    stable: change.stable ?? token.deathSaves.stable,
  },
});

/** Several attacks written at once, each on what the ones before left. */
export function createBlows(board: LoadedBoard) {
  let now = board.tokens;
  const tokens = new Map<string, TokenChange>();
  const sheets = new Map<string, SheetChange>();

  const worn = (fighter: Fighter, characterId: string | null): Fighter => {
    const sheet = sheets.get(characterId as string);
    return sheet?.temporary === undefined
      ? fighter
      : {
          ...fighter,
          temporaryHitPoints: sheet.temporary,
          endures: !sheet.use && fighter.endures === true,
        };
  };

  return {
    board: (): LoadedBoard => ({ ...board, tokens: now }),
    /** The sheets, minus what was lost or spent so far. */
    fightersFrom: (known: Fighters): Fighters => ({
      of: async (table, asked) => {
        const found = await known.of(table, asked);
        return new Map(
          asked.map(({ id, characterId }) => [id, worn(found.get(id) as Fighter, characterId)]),
        );
      },
    }),
    add(plan: Pick<Plan<unknown>, 'tokens' | 'sheets'>) {
      for (const change of plan.tokens) {
        const before = tokens.get(change.id);
        const blows = [before, change].flatMap((one) => one?.blows ?? []);
        tokens.set(change.id, { ...before, ...change, blows });
        now = now.map((token) => (token.id === change.id ? changed(token, change) : token));
      }
      for (const sheet of plan.sheets) {
        sheets.set(sheet.characterId, { ...sheets.get(sheet.characterId), ...sheet });
      }
    },
    tokens: () => [...tokens.values()],
    sheets: () => [...sheets.values()],
  };
}

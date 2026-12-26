// Generated from src/server/board/aiFound.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { ClueSense, ZoneKind } from '../../domain/board/GridMap.ts';
import type { BoardReader, MarkReader, TrapStates } from './ports.ts';
import { projectSecrets } from './secretsHandler.ts';

/** What the party found of a zone, as an AI that plays at the table is told: where, what and the words of its clue, and which of its tokens found it. */
export type FoundByAi = {
  zoneId: string;
  kind: ZoneKind;
  cells: number[];
  clue?: { text: string; sense: ClueSense };
  /** The tokens among those asked about that met the difficulty of the zone; none for a trap that went off in front of everybody and was found by nobody. */
  by: string[];
};

/** What `tokenIds` found on a board, or null when the board is not there. */
export type FoundReader = (
  boardId: string,
  tokenIds: readonly string[],
) => Promise<FoundByAi[] | null>;

/**
 * What an AI is told of what a board hides, always through the one projection that cuts it down for a player: only the
 * zones where one of `tokenIds` met the difficulty, and the traps that went off, so no zone that was not found and none of its
 * fields can reach the model.
 */
export function createFoundReader({
  store,
  traps,
}: {
  store: BoardReader & MarkReader;
  traps?: TrapStates;
}): FoundReader {
  return async (boardId, tokenIds) => {
    const board = await store.load(boardId);
    if (!board) return null;
    const [marks, read] = await Promise.all([
      store.marksOf(boardId),
      traps?.read(boardId).catch(() => undefined),
    ]);
    const asked = new Set(tokenIds);
    const { zones } = projectSecrets(board.map, marks, { tokenIds: asked }, read);
    return zones.map(({ id, kind, cells, clue }) => ({
      zoneId: id,
      kind,
      cells,
      ...(clue && { clue }),
      by: marks
        .filter((mark) => mark.zoneId === id && mark.found && asked.has(mark.tokenId))
        .map(({ tokenId }) => tokenId),
    }));
  };
}

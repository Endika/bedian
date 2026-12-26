// Generated from src/server/board/sheetHitPoints.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import { fitHitPoints } from '../../domain/board/hitPoints.ts';
import type { BoardStore, PartyVitals } from './ports.ts';

/** A character's hit points are read from its sheet, never from its token. */
export function withSheetHitPoints(store: BoardStore, vitals: PartyVitals): BoardStore {
  return {
    ...store,
    async load(boardId) {
      const board = await store.load(boardId);
      if (!board) return null;
      const ids = board.tokens.flatMap(({ characterId }) =>
        characterId === null ? [] : [characterId],
      );
      if (ids.length === 0) return board;
      const sheets = await vitals.of(board.profileId, ids).catch(() => new Map());
      const fromSheet = (token: BoardToken): BoardToken => {
        if (token.characterId === null) return token;
        const sheet = sheets.get(token.characterId);
        const hp = sheet && fitHitPoints(sheet.current, sheet.max);
        return { ...token, hpCurrent: hp?.current ?? null, hpMax: hp?.max ?? null };
      };
      return { ...board, tokens: board.tokens.map(fromSheet) };
    },
  };
}

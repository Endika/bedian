// Generated from src/server/board/openDoors.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { withOpenDoors } from '../../domain/board/doorsOnTheWay.ts';
import type { EdgeAddress } from '../../domain/board/edges.ts';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy.ts';
import { projectMapForPlayers } from './playerView.ts';
import type { BoardStore, LoadedBoard } from './ports.ts';
import { observe } from './sight.ts';
import { BOARD_WRITE_ERRORS } from './tokenControl.ts';

export type OpenDoors = (
  board: LoadedBoard,
  doors: readonly EdgeAddress[],
) => Promise<
  | { ok: true; version: number }
  | { ok: false; error: (typeof BOARD_WRITE_ERRORS)[keyof typeof BOARD_WRITE_ERRORS] }
>;

/** Opens doors of a board for whoever runs the table, saved with what the party sees through them; answers the version it is at then. */
export const createOpenDoors =
  (
    store: Pick<BoardStore, 'saveMap'>,
    visionFor: (profileId: string) => VisionPolicy | null,
  ): OpenDoors =>
  async (board, doors) => {
    const vision = visionFor(board.profileId);
    if (!vision) return { ok: false, error: 'unavailable' };
    const map = withOpenDoors(board.map, doors);
    const { sight } = observe(map, board.tokens, vision);
    const saved = await store.saveMap(
      board.id,
      map,
      projectMapForPlayers(map),
      board.version,
      sight,
    );
    return saved.ok
      ? { ok: true, version: saved.version }
      : { ok: false, error: BOARD_WRITE_ERRORS[saved.error] };
  };

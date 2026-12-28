import type { GridMap } from '../../domain/board/GridMap';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy';
import type { ByProfile } from '../ByProfile';
import { projectMapForPlayers } from './playerView';
import type { LoadedBoard, MapWriter } from './ports';
import { observe } from './sight';
import { BOARD_WRITE_ERRORS } from './tokenControl';

export type ChangeMap = (
  board: LoadedBoard,
  map: GridMap,
) => Promise<
  | { ok: true; version: number }
  | { ok: false; error: (typeof BOARD_WRITE_ERRORS)[keyof typeof BOARD_WRITE_ERRORS] }
>;

/** With what the group sees from then on. Answers the new version. */
export const createChangeMap =
  (store: MapWriter, visionFor: ByProfile<VisionPolicy>): ChangeMap =>
  async (board, map) => {
    const vision = visionFor(board.profileId);
    if (!vision) return { ok: false, error: 'unavailable' };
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

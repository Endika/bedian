import type { AmbientScript } from '../../domain/ambient/AmbientScript';
import { planWalks } from '../../domain/ambient/planWalks';
import type { MovementPolicy } from '../../domain/mechanics/MovementPolicy';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy';
import type { ByProfile } from '../ByProfile';
import { scriptsOn } from './localScripts';
import type { BoardReader, LoadedBoard, Townsfolk, WalkStore, WriteResult } from './ports';
import { observe } from './sight';

export type BoardWalkerDeps = {
  walks: WalkStore;
  scripts: readonly AmbientScript[];
  townsfolk: Pick<Townsfolk, 'ofCampaign'>;
  movementFor: ByProfile<MovementPolicy>;
  visionFor: ByProfile<VisionPolicy>;
};

export type AmbientWalkDeps = BoardWalkerDeps & { boards: BoardReader };

/** One version move even if nobody walks; an unknown profile throws. */
export function createBoardWalker({
  walks,
  scripts,
  townsfolk,
  movementFor,
  visionFor,
}: BoardWalkerDeps) {
  return async (board: LoadedBoard, again: boolean): Promise<WriteResult> => {
    const policy = movementFor(board.profileId);
    const vision = visionFor(board.profileId);
    if (policy === null || vision === null) throw new Error('rule profile unknown');
    const plan = planWalks({
      map: board.map,
      tokens: board.tokens,
      scripts: await scriptsOn(scripts, townsfolk, board.campaignId, board.tokens),
      memories: await walks.memories(board.id),
      version: board.version,
      policy,
    });
    const to = new Map(plan.moves.map((move) => [move.tokenId, move.to]));
    const moved = board.tokens.map((token) => ({ ...token, ...to.get(token.id) }));
    return walks.apply(
      board.id,
      board.version,
      plan,
      observe(board.map, moved, vision).sight,
      again,
    );
  };
}

/** No role check: no person asks. It throws, and the caller decides what then. */
export function createAmbientWalk({ boards, ...deps }: AmbientWalkDeps) {
  const walk = createBoardWalker(deps);
  return async (boardId: string): Promise<void> => {
    const board = await boards.load(boardId);
    if (board === null) return;
    const written = await walk(board, false);
    if (!written.ok) throw new Error(`walk not written: ${written.error}`);
  };
}

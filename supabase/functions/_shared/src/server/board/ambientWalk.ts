// Generated from src/server/board/ambientWalk.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AmbientScript } from '../../domain/ambient/AmbientScript.ts';
import { planWalks } from '../../domain/ambient/planWalks.ts';
import type { MovementPolicy } from '../../domain/mechanics/MovementPolicy.ts';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy.ts';
import type { ByProfile } from '../ByProfile.ts';
import { scriptsOn } from './localScripts.ts';
import type { BoardReader, LoadedBoard, Townsfolk, WalkStore, WriteResult } from './ports.ts';
import { observe } from './sight.ts';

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

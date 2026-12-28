// Generated from src/server/board/touchHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import { distanceFeet } from '../../domain/board/distance.ts';
import type { Cell } from '../../domain/board/edges.ts';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy.ts';
import type { ByProfile } from '../ByProfile.ts';
import { createWalkTraps, type Sprung } from './moveTraps.ts';
import type { LoadedBoard, TokenWalker } from './ports.ts';
import { observe } from './sight.ts';
import type { TrapDeps } from './trapFinish.ts';

export type TouchReply =
  { ok: true; trap: Sprung | null } | { ok: false; error: 'out_of_reach' | 'unavailable' };

export type Touch = (board: LoadedBoard, token: BoardToken, at: Cell) => Promise<TouchReply>;

/** A hand on a cell sets off its trap as a step would, and the token stays where it is. */
export function createTouch(deps: {
  store: TokenWalker;
  visionFor: ByProfile<VisionPolicy>;
  traps: TrapDeps;
}): Touch {
  const trapsAlong = createWalkTraps(deps.traps);
  return async (board, token, at) => {
    const { map, tokens } = board;
    if (distanceFeet(map, token, { ...at, size: 1 }) > map.cellFeet) {
      return { ok: false, error: 'out_of_reach' };
    }
    const vision = deps.visionFor(board.profileId);
    if (!vision) return { ok: false, error: 'unavailable' };
    const met = await trapsAlong(board, { ...token, size: 1 }, [at]);
    const trap = (await met?.met([at]))?.trap;
    if (!met || !trap) return { ok: true, trap: null };
    const saved = await deps.store.moveToken(
      board.id,
      token.id,
      { x: token.x, y: token.y },
      board.version,
      observe(map, tokens, vision).sight,
      undefined,
      undefined,
      undefined,
      { steps: [], trap },
    );
    if (!saved.ok) return { ok: false, error: 'unavailable' };
    return { ok: true, trap: (await met.finish(trap)).trap };
  };
}

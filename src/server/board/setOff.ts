import type { BoardToken } from '../../domain/board/BoardToken';
import type { Cell } from '../../domain/board/edges';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy';
import type { ByProfile } from '../ByProfile';
import { createWalkTraps, type Sprung } from './moveTraps';
import type { BoardReader, LoadedBoard, TokenWalker } from './ports';
import { observe } from './sight';
import type { TrapDeps } from './trapFinish';

export type SetOffDeps = {
  store: TokenWalker;
  visionFor: ByProfile<VisionPolicy>;
  traps: TrapDeps;
};

/** The trap that `at` holds goes off as if `token` stepped there; on the board nobody moves. */
export function createSetOff({ store, visionFor, traps }: SetOffDeps) {
  const trapsAlong = createWalkTraps(traps);
  return async (
    board: LoadedBoard,
    token: BoardToken,
    at: Cell,
  ): Promise<{ ok: true; trap: Sprung | null } | { ok: false; error: 'unavailable' }> => {
    const vision = visionFor(board.profileId);
    if (!vision) return { ok: false, error: 'unavailable' };
    const met = await trapsAlong(board, token, [at]);
    const trap = (await met?.met([at]))?.trap;
    if (!met || !trap) return { ok: true, trap: null };
    const { x, y } = board.tokens.find(({ id }) => id === token.id) as BoardToken;
    const saved = await store.moveToken(
      board.id,
      token.id,
      { x, y },
      board.version,
      observe(board.map, board.tokens, vision).sight,
      undefined,
      undefined,
      undefined,
      { steps: [], trap },
    );
    if (!saved.ok) return { ok: false, error: 'unavailable' };
    return { ok: true, trap: (await met.finish(trap)).trap };
  };
}

/** `before` is the board without the push, already written. */
export type Landed = (before: LoadedBoard, tokenId: string, to: Cell) => Promise<Sprung | null>;

/** When the board moves meanwhile. */
const ATTEMPTS = 2;

export function createLanded(deps: SetOffDeps & { store: BoardReader }): Landed {
  const setOff = createSetOff(deps);
  return async (before, tokenId, to) => {
    const pushed = before.tokens.find(({ id }) => id === tokenId) as BoardToken;
    for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
      const board = await deps.store.load(before.id);
      const now = board?.tokens.find(({ id }) => id === tokenId);
      if (!board || now?.x !== to.x || now.y !== to.y) return null;
      const done = await setOff(board, { ...now, x: pushed.x, y: pushed.y }, to);
      if (done.ok) return done.trap;
    }
    return null;
  };
}

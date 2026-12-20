// Generated from src/server/board/ambientWalk.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AmbientScript } from '../../domain/ambient/AmbientScript.ts';
import { planWalks } from '../../domain/ambient/planWalks.ts';
import type { MovementPolicy } from '../../domain/mechanics/MovementPolicy.ts';
import type { VisionPolicy } from '../../domain/mechanics/VisionPolicy.ts';
import type { BoardStore, WalkStore } from './ports.ts';
import { observe } from './sight.ts';

export type AmbientWalkDeps = {
  boards: Pick<BoardStore, 'load'>;
  walks: WalkStore;
  /** The library of scripts: what each townsperson does. */
  scripts: readonly AmbientScript[];
  /** How a rule profile prices movement, or null for a profile this server does not know. */
  movementFor(profileId: string): MovementPolicy | null;
  /** How a rule profile turns light into sight, or null for a profile this server does not know. */
  visionFor(profileId: string): VisionPolicy | null;
};

/**
 * Walks the townsfolk of a board for one round, by rule: the plan of `planWalks` is written with what the party
 * sees once they have moved, in one step that moves the board exactly one version, whether somebody walked or
 * not. Nobody is asked: there is no person nor model in it, so there is no check of a role. A board that is not
 * there is left alone. A failure throws, and the caller decides that the table can do without the walk.
 */
export function createAmbientWalk({
  boards,
  walks,
  scripts,
  movementFor,
  visionFor,
}: AmbientWalkDeps) {
  return async (boardId: string): Promise<void> => {
    const board = await boards.load(boardId);
    if (board === null) return;
    const policy = movementFor(board.profileId);
    const vision = visionFor(board.profileId);
    if (policy === null || vision === null) throw new Error('rule profile unknown');
    const plan = planWalks({
      map: board.map,
      tokens: board.tokens,
      scripts,
      memories: await walks.memories(board.id),
      version: board.version,
      policy,
    });
    const to = new Map(plan.moves.map((move) => [move.tokenId, move.to]));
    const moved = board.tokens.map((token) => ({ ...token, ...to.get(token.id) }));
    const written = await walks.apply(
      board.id,
      board.version,
      plan,
      observe(board.map, moved, vision).sight,
    );
    if (!written.ok) throw new Error(`walk not written: ${written.error}`);
  };
}

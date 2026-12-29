// Generated from src/server/board/moveTraps.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type BoardToken, isShownToPlayers, looksForParty } from '../../domain/board/BoardToken.ts';
import type { Cell } from '../../domain/board/edges.ts';
import type { Trap } from '../../domain/board/GridMap.ts';
import { newTriggers, type TrapCut, trapCut } from '../../domain/board/secrets/walkSecrets.ts';
import type { EffectResult } from '../combat/effectPlan.ts';
import type { LoadedBoard, SpringTrap, TrapState, WalkSecrets } from './ports.ts';
import { createTrapFinisher, pendingOf, type TrapDeps } from './trapFinish.ts';
import { hasEffect, trapKeys, trapText } from './trapPlay.ts';

/** With no `harm`, either the map does not say what it does (no `trap` that hurts) or it is still pending. */
export type Sprung = { name: string; trap?: Trap; harm?: EffectResult };

export type WalkedTraps = {
  /** Null when it goes into no armed trap. */
  cut: TrapCut | null;
  /** Undefined when it goes into none. */
  met(cells: readonly Cell[]): Promise<WalkSecrets | undefined>;
  /** Writes the effects still pending, `sprung` included. */
  finish(sprung: SpringTrap | null): Promise<{ wrote: boolean; trap: Sprung | null }>;
};

const canGoOff = (state: TrapState | undefined) =>
  !state || (state.armed && state.pendingKey === null);

export function createWalkTraps(deps: TrapDeps) {
  const finishEffects = createTrapFinisher(deps);

  async function spring(
    board: LoadedBoard,
    token: BoardToken,
    { zone }: TrapCut,
    timesSprung: number,
  ): Promise<SpringTrap> {
    const count = timesSprung + 1;
    const keys = await trapKeys(deps.sha256, board.id, zone.id, count);
    return {
      zoneId: zone.id,
      count,
      rearms: zone.trap.rearms,
      effectKey: hasEffect(zone.trap) ? keys.effectKey : null,
      lineKey: keys.lineKey,
      lines: [{ actor: await deps.authorOf(board.campaignId), text: trapText(token, zone) }],
    };
  }

  /**
   * Whoever the players see sets them off, whatever its side: one that nobody sees would be given
   * away. Null for that one, for a copy and when the zones cannot be read: it just moves.
   */
  return async (
    board: LoadedBoard,
    token: BoardToken,
    path: readonly Cell[],
  ): Promise<WalkedTraps | null> => {
    if (token.copyOf !== null || !isShownToPlayers(token)) return null;
    const read = await deps.states.read(board.id).catch(() => null);
    if (read === null) return null;
    const states = new Map(read.states.map((state) => [state.zoneId, state]));
    const stepped = new Set(read.stepped.map(({ zoneId }) => zoneId));
    const start = { x: token.x, y: token.y };
    const cut = trapCut(
      board.map,
      (zoneId) => canGoOff(states.get(zoneId)),
      start,
      path,
      token.size,
    );
    return {
      cut,
      async met(cells) {
        const steps = looksForParty(token)
          ? newTriggers(board.map, stepped, start, cells, token.size)
          : [];
        const trap =
          cut && cells.length === cut.steps
            ? await spring(board, token, cut, states.get(cut.zone.id)?.timesSprung ?? 0)
            : null;
        return steps.length > 0 || trap ? { steps, trap } : undefined;
      },
      async finish(sprung) {
        const pending = [
          ...read.states.flatMap(pendingOf),
          ...(sprung?.effectKey
            ? [{ zoneId: sprung.zoneId, tokenId: token.id, key: sprung.effectKey }]
            : []),
        ];
        const did = await finishEffects(board, pending);
        const harm = sprung?.effectKey && did.get(sprung.effectKey);
        const trap = sprung &&
          cut && { name: cut.zone.name.trim(), trap: cut.zone.trap, ...(harm && { harm }) };
        return { wrote: pending.length > 0, trap };
      },
    };
  };
}

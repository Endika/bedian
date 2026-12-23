// Generated from src/server/board/moveTraps.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type BoardToken, looksForParty } from '../../domain/board/BoardToken.ts';
import type { Cell } from '../../domain/board/edges.ts';
import { newTriggers, type TrapCut, trapCut } from '../../domain/board/secrets/walkSecrets.ts';
import type { LoadedBoard, SpringTrap, TrapState, WalkSecrets } from './ports.ts';
import { createTrapFinisher, pendingOf, type TrapDeps } from './trapFinish.ts';
import { hasEffect, trapKeys, trapText } from './trapPlay.ts';

/** What the walk of a token meets of the zones that act when somebody goes into them. */
export type WalkedTraps = {
  /** The trap that cuts the walk, or null when it goes into none that is armed. */
  cut: TrapCut | null;
  /** What walking `cells` writes of the zones: nothing when it goes into none. */
  met(cells: readonly Cell[]): Promise<WalkSecrets | undefined>;
  /** Works out the effects that are still to be written, the one of `sprung` too. Says whether there was any. */
  finish(sprung: SpringTrap | null): Promise<boolean>;
};

const canGoOff = (state: TrapState | undefined) =>
  !state || (state.armed && state.pendingKey === null);

export function createWalkTraps(deps: TrapDeps) {
  const finishEffects = createTrapFinisher(deps);

  /** The trap that goes off, written as its zone says, with the lines and the keys of this time. */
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

  /** The zones on the way of `token` along `path`, or null when it does not look for the party or they cannot be read: it just moves. */
  return async (
    board: LoadedBoard,
    token: BoardToken,
    path: readonly Cell[],
  ): Promise<WalkedTraps | null> => {
    if (!looksForParty(token)) return null;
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
        const steps = newTriggers(board.map, stepped, start, cells, token.size);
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
        if (pending.length === 0) return false;
        await finishEffects(board, pending);
        return true;
      },
    };
  };
}

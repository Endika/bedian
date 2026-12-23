import { describe, expect, test } from 'vitest';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import type { Cell } from '../../../src/domain/board/edges';
import type { GridMap, Zone } from '../../../src/domain/board/GridMap';
import { srdCombat } from '../../../src/domain/mechanics/srd/srdCombat';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import { srdPerception } from '../../../src/domain/mechanics/srd/srdPerception';
import { createMoveHandler } from '../../../src/server/board/moveHandler';
import { createCombatTurns } from '../../../src/server/combat/boardTurns';
import { createWalkReactions } from '../../../src/server/combat/opportunity';
import { withEdge } from '../../domain/board/moveFixtures';
import { visionFor } from '../board/boardFixtures';
import { fight } from './fight';
import { ANA, ARIA } from './world';

const combatFor = (profileId: string) => (profileId === 'srd-5.2' ? srdCombat : null);
const movementFor = (profileId: string) => (profileId === 'srd-5.2' ? srdMovement : null);

const WIDTH = 40;
const at = (x: number, y: number) => y * WIDTH + x;
const zone = (x: number, y: number): Zone => ({
  id: 'losa',
  kind: 'secret',
  name: 'La losa',
  dc: 10,
  skillId: null,
  cells: [at(x, y)],
});

/** Aria walks east past two goblins, so every step out of reach is attacked; a secret zone with a secret door beside it lies at (`x`, 2). */
async function walking(zoneAt: Cell | null, walled = false) {
  const w = await fight();
  const base = w.boards.board.map;
  let map: GridMap = {
    ...base,
    ambientLight: 'bright',
    zones: zoneAt ? [zone(zoneAt.x, zoneAt.y)] : [],
  };
  if (zoneAt) {
    map = withEdge(
      map,
      zoneAt,
      { x: zoneAt.x, y: zoneAt.y + 1 },
      { kind: 'secretDoor', state: 'closed' },
    );
  }
  if (walled) {
    for (let x = 0; x <= 4; x += 1) map = withEdge(map, { x, y: 2 }, { x, y: 3 }, { kind: 'wall' });
  }
  w.boards.board.map = map;
  const reactions = createWalkReactions({
    combats: w.combats,
    fighters: w.fighters,
    roller: w.dice.roller,
    combatFor,
    sha256: webCryptoSha256,
  });
  const handle = createMoveHandler({
    store: w.boards,
    roles: w.boards,
    movementFor,
    visionFor,
    turns: createCombatTurns({ combats: w.combats, combatFor }),
    reactions,
    notice: {
      perceptionFor: (id) => (id === 'srd-5.2' ? srdPerception : null),
      skills: { of: async () => new Map([['perception', 2]]) },
    },
  });
  const go = (path: [number, number][]) =>
    handle(ANA, {
      boardId: w.boards.board.id,
      tokenId: ARIA,
      path: path.map(([x, y]) => ({ x, y })),
      version: w.boards.board.version,
    });
  return { ...w, go };
}

const EAST: [number, number][] = [
  [2, 2],
  [3, 2],
  [4, 2],
  [5, 2],
];

describe('a walk that provokes attacks and notices what the map hides', () => {
  test('keeps the mark and the attacks together, in the same write', async () => {
    const w = await walking({ x: 3, y: 2 });
    w.roll(15, 3, 15, 2);
    const reply = await w.go(EAST);
    expect(reply.ok).toBe(true);
    expect(w.boards.markWrites).toStrictEqual([[{ zoneId: 'losa', score: 12, dc: 10 }]]);
    expect(w.row(ARIA).movedFeet).toBe(20);
    expect(w.lines().filter(({ kind }) => kind === 'combat_roll')).toHaveLength(2);
  });
});

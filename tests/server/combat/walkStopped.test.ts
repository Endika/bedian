import { describe, expect, test } from 'vitest';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import { srdCombat } from '../../../src/domain/mechanics/srd/srdCombat';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import { createMoveCore } from '../../../src/server/board/moveHandler';
import { createCombatTurns } from '../../../src/server/combat/boardTurns';
import { createWalkReactions } from '../../../src/server/combat/opportunity';
import { visionFor } from '../board/boardFixtures';
import { fight } from './fight';
import { ANA, ARIA, GOB1 } from './world';

const combatFor = (profileId: string) => (profileId === 'srd-5.2' ? srdCombat : null);
const movementFor = (profileId: string) => (profileId === 'srd-5.2' ? srdMovement : null);

async function walking() {
  const w = await fight({});
  const core = createMoveCore({
    store: w.boards,
    roles: w.boards,
    movementFor,
    visionFor,
    turns: createCombatTurns({ combats: w.combats, combatFor }),
    reactions: createWalkReactions({
      combats: w.combats,
      fighters: w.fighters,
      roller: w.dice.roller,
      combatFor,
      sha256: webCryptoSha256,
    }),
  });
  const go = (path: [number, number][]) =>
    core(ANA, {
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

describe('where a walk in a combat ends', () => {
  test('is told, with the attack that dropped the walker as the reason, when it falls on the way', async () => {
    const w = await walking();
    w.token(ARIA).hpCurrent = 4;
    w.roll(15, 3);
    expect(await w.go(EAST)).toMatchObject({ ok: true, stopped: { x: 3, y: 2, why: 'attack' } });
  });

  test('comes with the lines of the attacks it met, and with none when it met none', async () => {
    const w = await walking();
    w.roll(15, 3, 15, 3);
    expect(await w.go(EAST)).toMatchObject({
      ok: true,
      provoked: expect.arrayContaining([expect.objectContaining({ kind: 'combat_roll' })]),
    });
    const free = await walking();
    for (const token of free.boards.board.tokens) if (token.id !== ARIA) token.x = 9;
    expect(await free.go([[1, 2]])).toMatchObject({ ok: true, provoked: [] });
  });

  test('is told, with the cell it never left, when it falls on the step it leaves by', async () => {
    const w = await walking();
    w.token(ARIA).hpCurrent = 1;
    Object.assign(w.token(GOB1), { x: 1, y: 0 });
    w.roll(15, 3);
    expect(await w.go([[1, 2]])).toMatchObject({
      ok: true,
      stopped: { x: 1, y: 1, why: 'attack' },
    });
  });
});

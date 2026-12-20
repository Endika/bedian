import { describe, expect, test } from 'vitest';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import type { GridMap, Trap, Zone } from '../../../src/domain/board/GridMap';
import { srdCombat } from '../../../src/domain/mechanics/srd/srdCombat';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import { srdPerception } from '../../../src/domain/mechanics/srd/srdPerception';
import { createMoveCore } from '../../../src/server/board/moveHandler';
import { createCombatTurns } from '../../../src/server/combat/boardTurns';
import { createEffectCore } from '../../../src/server/combat/effectHandler';
import { createWalkReactions } from '../../../src/server/combat/opportunity';
import type { CombatCampaign } from '../../../src/server/combat/ports';
import { createFakeTraps } from '../../fakes/fakeTrapStates';
import { visionFor } from '../board/boardFixtures';
import { fight } from './fight';
import { ANA, ARIA, BRAN } from './world';

const combatFor = (profileId: string) => (profileId === 'srd-5.2' ? srdCombat : null);
const movementFor = (profileId: string) => (profileId === 'srd-5.2' ? srdMovement : null);

const WIDTH = 40;
const at = (x: number, y: number) => y * WIDTH + x;

const TRAP: Trap = {
  abilityId: 'dex',
  dc: 13,
  damage: '2d10',
  damageTypeId: 'bludgeoning',
  halfOnSuccess: true,
  conditionId: null,
  rearms: false,
};

const trapAt = (x: number, y: number, id = 'losa'): Zone => ({
  id,
  kind: 'trap',
  name: 'Losa suelta',
  dc: 10,
  skillId: null,
  cells: [at(x, y)],
  trap: TRAP,
});

/** Aria walks east past two goblins, so every step that leaves the reach of one is attacked: the third step and the fourth. */
async function walking(zones: Zone[]) {
  const w = await fight();
  const map: GridMap = { ...w.boards.board.map, ambientLight: 'bright', zones };
  w.boards.board.map = map;
  const traps = createFakeTraps();
  const campaign = (await w.combats.campaignOf(w.boards.board.campaignId)) as CombatCampaign;
  const effect = createEffectCore(w.aiDeps);
  traps.deps.effect = async (campaignId, actor, key, request) =>
    effect(actor, campaign, campaignId, key, request);
  const handle = createMoveCore({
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
    notice: {
      perceptionFor: (id) => (id === 'srd-5.2' ? srdPerception : null),
      skills: { of: async () => new Map([['perception', 2]]) },
    },
    traps: traps.deps,
  });
  const go = (path: [number, number][]) =>
    handle(ANA, {
      boardId: w.boards.board.id,
      tokenId: ARIA,
      path: path.map(([x, y]) => ({ x, y })),
      version: w.boards.board.version,
    });
  const attacks = () =>
    w.lines().filter(({ kind, body }) => kind === 'combat_roll' && body.what === 'attack');
  return { ...w, go, traps, attacks };
}

const EAST: [number, number][] = [
  [2, 2],
  [3, 2],
  [4, 2],
  [5, 2],
];

describe('a walk in a combat into a trap', () => {
  test('is cut there: the feet are those of the cells walked, the attacks after it are never made, and the effect is written with the turn', async () => {
    const free = await walking([]);
    free.roll(2, 2);
    await free.go(EAST);
    expect(free.attacks()).toHaveLength(2);

    const w = await walking([trapAt(4, 2)]);
    w.roll(2, 5, 3);
    const reply = await w.go(EAST);
    expect(reply).toMatchObject({ ok: true, cost: 15 });
    expect(w.token(ARIA)).toMatchObject({ x: 4, y: 2, hpCurrent: 5 });
    expect(w.row(ARIA).movedFeet).toBe(15);
    expect(w.attacks()).toHaveLength(1);
    expect(w.boards.secretWrites[0]?.trap).toMatchObject({ zoneId: 'losa', count: 1 });
    const saves = w.lines().filter(({ body }) => body.what === 'save');
    expect(saves).toHaveLength(1);
    expect(saves[0]).toMatchObject({
      actor: { kind: 'ai_gm' },
      visibility: 'all',
      body: { against: 13, outcome: 'failure', label: 'Losa suelta' },
    });
    expect(w.lines().some(({ body }) => body.what === 'damage' && body.amount === 5)).toBe(true);
    expect(w.traps.fake.settles).toHaveLength(1);
  });

  test('is never reached by a walker who falls to the attacks before it: no trap goes off, and it stays where it fell', async () => {
    const w = await walking([trapAt(4, 2)]);
    w.token(ARIA).hpCurrent = 4;
    w.roll(15, 3);
    const reply = await w.go(EAST);
    expect(reply).toMatchObject({ ok: true, cost: 10 });
    expect(w.token(ARIA)).toMatchObject({ x: 3, y: 2 });
    expect(w.boards.secretWrites).toStrictEqual([undefined]);
    expect(w.traps.fake.effects).toStrictEqual([]);
  });

  test('goes off when the walker survives the attack that is made on the step into the trap', async () => {
    const w = await walking([trapAt(4, 2)]);
    w.token(ARIA).hpCurrent = 12;
    w.roll(15, 3, 4, 3);
    await w.go(EAST);
    expect(w.attacks()).toHaveLength(1);
    expect(w.boards.secretWrites[0]?.trap?.zoneId).toBe('losa');
    expect(w.token(ARIA)).toMatchObject({ x: 4, y: 2 });
  });

  test('is cut short without a reason when a creature holds the cell of the trap, though the attacks before it were all made', async () => {
    const w = await walking([trapAt(4, 2)]);
    Object.assign(w.token(BRAN), { x: 4, y: 2 });
    w.token(ARIA).hpCurrent = 12;
    w.roll(15, 3, 4, 3);
    const reply = await w.go(EAST);
    expect(reply).toMatchObject({ ok: true, stopped: { x: 3, y: 2, why: null } });
  });

  test('is made all the same when no attack is provoked before the trap, with only the move and the effect', async () => {
    const w = await walking([trapAt(2, 2)]);
    w.roll(5, 3);
    const reply = await w.go(EAST);
    expect(reply).toMatchObject({ ok: true, cost: 5 });
    expect(w.attacks()).toHaveLength(0);
    expect(w.token(ARIA)).toMatchObject({ x: 2, y: 2, hpCurrent: 5 });
    expect(w.boards.spends[0]?.feet).toBe(5);
  });
});

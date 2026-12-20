import { describe, expect, test } from 'vitest';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import { srdCombat } from '../../../src/domain/mechanics/srd/srdCombat';
import { srdMovement } from '../../../src/domain/mechanics/srd/srdMovement';
import { createMoveHandler } from '../../../src/server/board/moveHandler';
import { createCombatTurns } from '../../../src/server/combat/boardTurns';
import { createWalkReactions } from '../../../src/server/combat/opportunity';
import { visionFor } from '../board/boardFixtures';
import { bodyOf, fight, goblin } from './fight';
import { ANA, ARIA, BRAN, GM, GOB1, GOB2, ORC, SHADE } from './world';

const combatFor = (profileId: string) => (profileId === 'srd-5.2' ? srdCombat : null);
const movementFor = (profileId: string) => (profileId === 'srd-5.2' ? srdMovement : null);

/** Aria (1,1) between goblins at (2,1) and (3,1): the row below leads out of the reach of the first and then of the second. */
async function walking(options: { extra?: string[]; reacting?: boolean } = {}) {
  const w = await fight(options.extra === undefined ? {} : { extra: options.extra });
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
    ...(options.reacting === false ? {} : { reactions }),
  });
  const go = (user: string, tokenId: string, path: [number, number][], key?: string) =>
    handle(
      user,
      {
        boardId: w.boards.board.id,
        tokenId,
        path: path.map(([x, y]) => ({ x, y })),
        version: w.boards.board.version,
      },
      key,
    );
  return { ...w, go };
}

const EAST: [number, number][] = [
  [2, 2],
  [3, 2],
  [4, 2],
  [5, 2],
];

describe('a walk in the turn of a combat that provokes an attack', () => {
  test('is the move, the attacks, the reactions and their lines, written together', async () => {
    const w = await walking();
    w.roll(15, 3, 15, 2);
    const before = w.boards.board.version;
    const reply = await w.go(ANA, ARIA, EAST);
    expect(reply).toMatchObject({ ok: true, cost: 20 });
    expect(w.token(ARIA)).toMatchObject({ x: 5, y: 2, hpCurrent: 1 });
    expect(w.row(ARIA).movedFeet).toBe(20);
    expect(w.row(GOB1).reactionUsed).toBe(true);
    expect(w.row(GOB2).reactionUsed).toBe(true);
    expect(w.lines().filter(({ kind }) => kind === 'combat_roll')).toHaveLength(2);
    expect(w.boards.board.version).toBeGreaterThan(before);
    expect(w.combats.temporaries.size).toBe(1);
  });

  test('says nothing of the attacks in the answer, which is what a move always said', async () => {
    const w = await walking();
    w.roll(15, 3, 15, 2);
    const reply = await w.go(ANA, ARIA, EAST);
    expect(Object.keys(reply).sort()).toStrictEqual(['cost', 'ok', 'tokens', 'version']);
    expect(reply.ok && reply.tokens.find(({ id }) => id === ARIA)).toMatchObject({ hpCurrent: 1 });
  });

  test('ends on the cell where the walker falls, and takes only the feet it walked', async () => {
    const w = await walking();
    w.token(ARIA).hpCurrent = 4;
    w.roll(15, 3);
    const reply = await w.go(ANA, ARIA, EAST);
    expect(reply).toMatchObject({ ok: true, cost: 10 });
    expect(w.token(ARIA)).toMatchObject({ x: 3, y: 2, hpCurrent: 0 });
    expect(w.row(ARIA).movedFeet).toBe(10);
    expect(w.row(ARIA).fellRound).toBe(1);
    expect(w.row(GOB2).reactionUsed).toBe(false);
    expect(reply.ok && reply.tokens.find(({ id }) => id === ARIA)).toMatchObject({ x: 3, y: 2 });
  });

  test('stays where it was, having spent nothing, when it falls on the step it leaves by', async () => {
    const w = await walking();
    w.token(ARIA).hpCurrent = 1;
    Object.assign(w.token(GOB1), { x: 1, y: 0 });
    w.roll(15, 3);
    const reply = await w.go(ANA, ARIA, [[1, 2]]);
    expect(reply).toMatchObject({ ok: true, cost: 0 });
    expect(w.token(ARIA)).toMatchObject({ x: 1, y: 1 });
    expect(w.row(ARIA).movedFeet).toBe(0);
    expect(w.row(ARIA).fellRound).toBe(1);
  });

  test('never attacks twice: the same request again is stale, and nothing is rolled or written', async () => {
    const w = await walking();
    w.roll(15, 3, 15, 2);
    const stale = { boardId: w.boards.board.id, tokenId: ARIA, version: w.boards.board.version };
    await w.go(ANA, ARIA, EAST);
    const asked = w.requests().length;
    const written = w.combats.events.length;
    const again = await createMoveHandler({
      store: w.boards,
      roles: w.boards,
      movementFor,
      visionFor,
      turns: createCombatTurns({ combats: w.combats, combatFor }),
    })(ANA, { ...stale, path: EAST.map(([x, y]) => ({ x, y })) });
    expect(again).toStrictEqual({ ok: false, error: 'stale_version' });
    expect(w.requests()).toHaveLength(asked);
    expect(w.combats.events).toHaveLength(written);
  });

  describe('that fells the walker on the cell of a friend it was crossing', () => {
    test('puts it back where it started when that was the first step', async () => {
      const w = await walking();
      Object.assign(w.token(BRAN), { x: 1, y: 2 });
      w.token(ARIA).hpCurrent = 4;
      w.roll(15, 3);
      const reply = await w.go(ANA, ARIA, [
        [1, 2],
        [1, 3],
        [1, 4],
      ]);
      expect(reply).toMatchObject({ ok: true, cost: 0 });
      expect(w.token(ARIA)).toMatchObject({ x: 1, y: 1, hpCurrent: 0 });
      expect(w.row(ARIA).movedFeet).toBe(0);
      expect(w.row(ARIA).fellRound).toBe(1);
    });

    test('puts it on the last cell before the friend when that was a later step, paying only up to there', async () => {
      const w = await walking();
      Object.assign(w.token(BRAN), { x: 3, y: 2 });
      w.token(ARIA).hpCurrent = 4;
      w.roll(15, 3);
      const reply = await w.go(ANA, ARIA, EAST);
      expect(reply).toMatchObject({ ok: true, cost: 5 });
      expect(w.token(ARIA)).toMatchObject({ x: 2, y: 2, hpCurrent: 0 });
      expect(w.row(ARIA).movedFeet).toBe(5);
    });

    test('does the same for a friend that only the server sees', async () => {
      const w = await walking();
      Object.assign(w.token(ORC), { x: 1, y: 2, side: 'neutral', hidden: true });
      w.token(ARIA).hpCurrent = 4;
      w.roll(15, 3);
      const reply = await w.go(ANA, ARIA, [
        [1, 2],
        [1, 3],
        [1, 4],
      ]);
      expect(reply).toMatchObject({ ok: true, cost: 0 });
      expect(w.token(ARIA)).toMatchObject({ x: 1, y: 1 });
    });
  });

  test('a foe that the group does not see provokes nothing from the party, and nothing is rolled or written', async () => {
    const w = await walking();
    w.passTo(GOB1);
    w.token(GOB1).hidden = true;
    const written = w.combats.events.length;
    const reply = await w.go(GM, GOB1, [
      [2, 2],
      [2, 3],
      [2, 4],
    ]);
    expect(reply.ok).toBe(true);
    expect(w.requests()).toHaveLength(0);
    expect(w.combats.events).toHaveLength(written);
    expect(w.row(ARIA).reactionUsed).toBe(false);
  });

  test('a foe that is not shown to the party provokes nothing either', async () => {
    const w = await walking();
    w.passTo(GOB1);
    w.token(GOB1).visibleToParty = false;
    const reply = await w.go(GM, GOB1, [
      [2, 2],
      [2, 3],
      [2, 4],
    ]);
    expect(reply.ok).toBe(true);
    expect(w.requests()).toHaveLength(0);
  });

  test('is refused as unavailable, with nothing moved, when a die cannot be rolled', async () => {
    const w = await walking();
    w.dice.failNext('rate_limited');
    const written = w.combats.events.length;
    expect(await w.go(ANA, ARIA, EAST)).toStrictEqual({ ok: false, error: 'unavailable' });
    expect(w.token(ARIA)).toMatchObject({ x: 1, y: 1 });
    expect(w.combats.events).toHaveLength(written);
    expect(w.row(ARIA).movedFeet).toBe(0);
  });

  test('hangs the dice from the key of the step that asks, so that a step tried again meets the same ones', async () => {
    const w = await walking();
    w.roll(15, 3, 15, 2);
    await w.go(
      ANA,
      ARIA,
      [
        [2, 2],
        [3, 2],
        [4, 2],
      ],
      'turn:1:0',
    );
    const keys = w.requests().map(({ requestKey }) => requestKey);
    const other = await walking();
    other.roll(15, 3, 15, 2);
    await other.go(
      ANA,
      ARIA,
      [
        [2, 2],
        [3, 2],
        [4, 2],
      ],
      'turn:1:0',
    );
    expect(other.requests().map(({ requestKey }) => requestKey)).toStrictEqual(keys);
    const third = await walking();
    third.roll(15, 3, 15, 2);
    await third.go(ANA, ARIA, [
      [2, 2],
      [3, 2],
      [4, 2],
    ]);
    expect(third.requests().map(({ requestKey }) => requestKey)).not.toStrictEqual(keys);
  });

  test('is not provoked by the game master moving a creature out of its turn, which is a placement', async () => {
    const w = await walking();
    const reply = await w.go(GM, GOB1, [
      [2, 2],
      [2, 3],
      [2, 4],
    ]);
    expect(reply.ok).toBe(true);
    expect(w.requests()).toHaveLength(0);
    expect(w.row(ARIA).reactionUsed).toBe(false);
  });

  test('is not provoked in a table that works out no attacks, or by a free move of the game master', async () => {
    const w = await walking({ reacting: false });
    expect((await w.go(ANA, ARIA, EAST)).ok).toBe(true);
    expect(w.requests()).toHaveLength(0);
    const free = await walking();
    const reply = await createMoveHandler({
      store: free.boards,
      roles: free.boards,
      movementFor,
      visionFor,
      turns: createCombatTurns({ combats: free.combats, combatFor }),
      reactions: { along: async () => ({ ok: false }) },
    })(GM, {
      boardId: free.boards.board.id,
      tokenId: ARIA,
      path: [{ x: 5, y: 5 }],
      version: free.boards.board.version,
      free: true,
    });
    expect(reply.ok).toBe(true);
  });

  test('asks nobody about a walk out of a combat, and asks about the path and the key of one in it', async () => {
    const w = await walking();
    const asked: unknown[] = [];
    const spy = {
      along: async (request: unknown) => {
        asked.push(request);
        return { ok: true, walk: null } as const;
      },
    };
    const handler = (turns: boolean) =>
      createMoveHandler({
        store: w.boards,
        roles: w.boards,
        movementFor,
        visionFor,
        ...(turns ? { turns: createCombatTurns({ combats: w.combats, combatFor }) } : {}),
        reactions: spy,
      });
    const body = (path: [number, number][]) => ({
      boardId: w.boards.board.id,
      tokenId: ARIA,
      path: path.map(([x, y]) => ({ x, y })),
      version: w.boards.board.version,
    });
    expect((await handler(false)(ANA, body([[1, 2]]))).ok).toBe(true);
    expect(asked).toHaveLength(0);
    expect((await handler(true)(ANA, body([[1, 3]]), 'step:1:0')).ok).toBe(true);
    expect(asked).toStrictEqual([
      expect.objectContaining({
        cells: [{ x: 1, y: 3 }],
        key: 'step:1:0',
        token: expect.objectContaining({ id: ARIA }),
      }),
    ]);
  });

  test('is provoked by the party too: a foe that walks away from the one who has its reach is attacked, and the line tells its armour to the game master', async () => {
    const w = await walking();
    w.passTo(GOB1);
    w.roll(15, 3);
    const reply = await w.go(GM, GOB1, [
      [2, 2],
      [2, 3],
      [2, 4],
    ]);
    expect(reply.ok).toBe(true);
    expect(w.row(ARIA).reactionUsed).toBe(true);
    const [truth] = w.lines().filter(({ kind }) => kind === 'combat_roll');
    expect(truth?.actor).toStrictEqual({ kind: 'person', userId: 'owner' });
    expect(bodyOf(truth as never)).toMatchObject({
      what: 'attack',
      who: { name: 'Aria' },
      against: 13,
    });
  });

  test('tells a player nothing of a creature they cannot see: not in the answer, not in what they read', async () => {
    const w = await walking({ extra: [SHADE] });
    for (const id of [GOB1, GOB2]) w.row(id).holdReaction = true;
    Object.assign(w.token(SHADE), { x: 1, y: 0 });
    w.fighters.fighters.set(SHADE, goblin);
    w.roll(15, 3);
    const reply = await w.go(ANA, ARIA, [[1, 2]]);
    expect(reply.ok && reply.tokens.map(({ id }) => id)).not.toContain(SHADE);
    expect(JSON.stringify(reply)).not.toContain('Sombra');
    const read = w
      .lines()
      .filter(({ visibility }) => visibility === 'all')
      .map(bodyOf);
    expect(JSON.stringify(read)).not.toContain(SHADE);
    expect(JSON.stringify(read)).not.toContain('Sombra');
    expect(w.row(SHADE).reactionUsed).toBe(true);
  });
});

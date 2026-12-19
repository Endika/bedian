import { describe, expect, test, vi } from 'vitest';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import type { Cell } from '../../../src/domain/board/edges';
import type { CombatPolicy, Reactor } from '../../../src/domain/mechanics/CombatPolicy';
import { srdCombat } from '../../../src/domain/mechanics/srd/srdCombat';
import type { WalkReaction } from '../../../src/server/board/ports';
import { createWalkReactions } from '../../../src/server/combat/opportunity';
import type { FighterAttack } from '../../../src/server/combat/ports';
import { withWall } from '../../domain/board/moveFixtures';
import { aria, bodyOf, fight, goblin } from './fight';
import { ARIA, BRAN, GOB1, GOB2, ORC, SHADE } from './world';

/**
 * Aria at (1,1) with a goblin at (2,1) and another at (3,1). Walking east along the row below, she leaves the reach of
 * the first on her third step and of the second on her fourth.
 */
async function walk(options: { extra?: string[]; policy?: CombatPolicy } = {}) {
  const w = await fight(options);
  const reactions = createWalkReactions({
    combats: w.combats,
    fighters: w.fighters,
    roller: w.dice.roller,
    combatFor: (profileId) => (profileId === 'srd-5.2' ? (options.policy ?? srdCombat) : null),
    sha256: webCryptoSha256,
  });
  const along = (cells: Cell[], extra: { key?: string; tokenId?: string } = {}) =>
    reactions.along({
      board: w.boards.board,
      token: w.token(extra.tokenId ?? ARIA),
      cells,
      ...(extra.key === undefined ? {} : { key: extra.key }),
    });
  const made = async (cells: Cell[], extra: { key?: string; tokenId?: string } = {}) => {
    const answer = await along(cells, extra);
    if (!answer.ok) throw new Error('the walk was refused');
    return answer.walk;
  };
  return { ...w, along, made };
}

const EAST: Cell[] = [
  { x: 2, y: 2 },
  { x: 3, y: 2 },
  { x: 4, y: 2 },
  { x: 5, y: 2 },
];

const claws = (goblin.attacks as readonly FighterAttack[])[0] as FighterAttack;

const spentBy = (walkOf: WalkReaction | null) => walkOf?.attack.spent.map(({ tokenId }) => tokenId);

describe('a walk that leaves the reach of a hostile creature', () => {
  test('provokes the first melee attack of each creature it leaves, in the order of the path', async () => {
    const w = await walk();
    w.roll(15, 3, 15, 2);
    const made = await w.made(EAST);
    expect(made?.steps).toBe(4);
    expect(spentBy(made)).toStrictEqual([GOB1, GOB2]);
    expect(made?.attack.spent).toStrictEqual([
      { tokenId: GOB1, reactionUsed: true },
      { tokenId: GOB2, reactionUsed: true },
    ]);
    expect(made?.attack.fell).toBe(false);
    expect(w.requests()[0]).toMatchObject({
      campaignId: expect.any(String),
      rollerId: 'owner',
      visibility: 'public',
    });
    expect(w.requests().map(({ spec }) => spec)).toStrictEqual([
      '1d20+4',
      '1d6+2',
      '1d20+4',
      '1d6+2',
    ]);
  });

  test('works each attack out against what the one before left, and the changes are the last of each', async () => {
    const w = await walk();
    w.token(ARIA).hpCurrent = 9;
    w.roll(15, 3, 15, 4);
    const made = await w.made(EAST);
    expect(made?.attack.tokens).toStrictEqual([
      expect.objectContaining({ id: ARIA, hpCurrent: 0, deathSuccesses: 0, deathFailures: 0 }),
    ]);
    expect(made?.attack.sheets).toStrictEqual([
      { characterId: 'ch-aria', current: 0, temporary: 0 },
    ]);
    expect(made?.attack.fell).toBe(true);
    expect(made?.steps).toBe(3);
    expect(made?.tokens.find(({ id }) => id === ARIA)).toMatchObject({ hpCurrent: 0, x: 1, y: 1 });
    expect(made?.tokens.find(({ id }) => id === GOB1)).toMatchObject({ hpCurrent: 30 });
  });

  test('stops where the walker falls, asks nobody else and rolls no more', async () => {
    const w = await walk();
    w.token(ARIA).hpCurrent = 4;
    w.roll(15, 3);
    const made = await w.made(EAST);
    expect(made?.steps).toBe(2);
    expect(spentBy(made)).toStrictEqual([GOB1]);
    expect(w.requests()).toHaveLength(2);
    expect(made?.attack.fell).toBe(true);
  });

  test('falls on the first step without having walked at all', async () => {
    const w = await walk();
    w.token(ARIA).hpCurrent = 1;
    Object.assign(w.token(GOB1), { x: 1, y: 0 });
    w.roll(15, 3);
    const made = await w.made([{ x: 1, y: 2 }]);
    expect(made?.steps).toBe(0);
    expect(made?.attack.fell).toBe(true);
    expect(made?.tokens.find(({ id }) => id === ARIA)).toMatchObject({ x: 1, y: 1 });
  });

  test('is none when it stays inside the reach, comes closer or never was within it', async () => {
    const w = await walk();
    expect(await w.made([{ x: 1, y: 2 }])).toBeNull();
    expect(await w.made([{ x: 2, y: 2 }])).toBeNull();
    expect(w.requests()).toHaveLength(0);
  });

  test('is none for a creature that disengaged', async () => {
    const w = await walk();
    w.row(ARIA).disengaged = true;
    expect(await w.made(EAST)).toBeNull();
    expect(w.requests()).toHaveLength(0);
  });

  test('is not answered by one that holds its reaction, has spent it or cannot act, but the others do', async () => {
    const w = await walk();
    w.row(GOB1).holdReaction = true;
    w.roll(15, 3);
    expect(spentBy(await w.made(EAST))).toStrictEqual([GOB2]);
    w.row(GOB1).holdReaction = false;
    w.row(GOB1).reactionUsed = true;
    w.roll(15, 3);
    expect(spentBy(await w.made(EAST, { key: 'again' }))).toStrictEqual([GOB2]);
    w.row(GOB1).reactionUsed = false;
    w.token(GOB1).conditions = ['stunned'];
    w.roll(15, 3);
    expect(spentBy(await w.made(EAST, { key: 'more' }))).toStrictEqual([GOB2]);
  });

  test('is not answered by one that is down, is not hostile, is a copy, is scenery or has no melee attack', async () => {
    const w = await walk();
    w.token(GOB1).hpCurrent = 0;
    w.token(GOB2).side = 'party';
    expect(await w.made(EAST)).toBeNull();
    w.token(GOB1).hpCurrent = 30;
    w.token(GOB1).copyOf = GOB2;
    expect(await w.made(EAST)).toBeNull();
    w.token(GOB1).copyOf = null;
    w.token(GOB1).side = 'ambient';
    expect(await w.made(EAST)).toBeNull();
    w.token(GOB1).side = 'foe';
    w.fighters.fighters.set(GOB1, {
      ...goblin,
      attacks: [{ ...claws, reachFeet: null, normalFeet: 30, longFeet: null }],
    });
    expect(await w.made(EAST)).toBeNull();
    const { attacks: _none, ...bare } = goblin;
    w.fighters.fighters.set(GOB1, bare);
    expect(await w.made(EAST)).toBeNull();
    expect(w.requests()).toHaveLength(0);
  });

  test('is answered with the first attack that has a reach, and by a weapon as well as by an entry', async () => {
    const w = await walk();
    w.fighters.fighters.set(GOB1, {
      ...goblin,
      attacks: [
        {
          ...claws,
          source: 'weapon',
          id: 'bow',
          reachFeet: null,
          normalFeet: 80,
          longFeet: null,
          bonus: 9,
        },
        {
          ...claws,
          source: 'weapon',
          id: 'spear',
          bonus: 6,
          reachFeet: 10,
          name: 'Lanza',
        },
      ],
    });
    w.roll(15, 3, 15, 3);
    const made = await w.made([
      { x: 2, y: 2 },
      { x: 3, y: 2 },
      { x: 4, y: 2 },
      { x: 5, y: 3 },
    ]);
    expect(spentBy(made)).toStrictEqual([GOB1, GOB2]);
    expect(w.requests()[0]?.spec).toBe('1d20+6');
  });

  test('needs the walker seen: not through a wall, not by a blind creature, not when it is invisible', async () => {
    const w = await walk();
    w.token(GOB1).conditions = ['blinded'];
    w.roll(15, 3);
    expect(spentBy(await w.made(EAST))).toStrictEqual([GOB2]);
    w.token(GOB1).conditions = [];
    w.token(ARIA).conditions = ['invisible'];
    expect(await w.made(EAST, { key: 'x' })).toBeNull();
    w.token(ARIA).conditions = [];
    w.boards.board.map = withWall(w.boards.board.map, { x: 2, y: 1 }, { x: 2, y: 2 });
    w.boards.board.map = withWall(w.boards.board.map, { x: 2, y: 2 }, { x: 3, y: 2 });
    w.roll(15, 3);
    const behind = await w.made(
      [
        { x: 1, y: 2 },
        { x: 1, y: 3 },
        { x: 1, y: 4 },
      ],
      { key: 'y' },
    );
    expect(behind).toBeNull();
  });

  test('is made by a foe on a walker of the party side that the group does not see, which is its own business', async () => {
    const w = await walk();
    Object.assign(w.token(ARIA), { side: 'neutral', hidden: true });
    w.roll(15, 3, 15, 2);
    expect(spentBy(await w.made(EAST))).toStrictEqual([GOB1, GOB2]);
  });

  test('is none when nobody is hostile to the walker, or no combat is on', async () => {
    const w = await walk();
    for (const id of [GOB1, GOB2, ORC]) w.token(id).side = 'party';
    expect(await w.made(EAST)).toBeNull();
    w.combats.combat = null;
    expect(await w.made(EAST)).toBeNull();
  });

  test('rolls with keys that come from the walk, so that asking again meets the same dice and the same lines', async () => {
    const w = await walk();
    w.roll(15, 3, 15, 2);
    const first = await w.made(EAST);
    const again = await w.made(EAST);
    expect(again).toStrictEqual(first);
    expect(w.requests()).toHaveLength(8);
    expect(new Set(w.requests().map(({ requestKey }) => requestKey)).size).toBe(4);
    w.roll(1, 1, 1, 1);
    const other = await w.made(EAST, { key: 'step:2:0' });
    expect(other?.attack.requestKey).not.toBe(first?.attack.requestKey);
    expect(await w.made(EAST, { key: 'step:2:0' })).toStrictEqual(other);
  });

  test('writes the lines of the attacks as any attack of the combat, the first under the key', async () => {
    const w = await walk();
    w.roll(15, 3);
    const made = await w.made([
      { x: 1, y: 2 },
      { x: 1, y: 3 },
    ]);
    expect(
      made?.attack.events.map(({ kind, visibility }) => `${kind} ${visibility}`),
    ).toStrictEqual(['combat_roll all']);
    expect(bodyOf(made?.attack.events[0] as { body: unknown })).toMatchObject({
      what: 'attack',
      outcome: 'hit',
    });
  });

  test('is made by a creature the group cannot see, in the lines of the twins: the group is told of whom it cannot name', async () => {
    const w = await walk({ extra: [SHADE] });
    for (const id of [GOB1, GOB2]) w.row(id).holdReaction = true;
    Object.assign(w.token(SHADE), { x: 1, y: 0 });
    w.fighters.fighters.set(SHADE, goblin);
    w.roll(15, 3);
    const made = await w.made([{ x: 1, y: 2 }]);
    expect(spentBy(made)).toStrictEqual([SHADE]);
    expect(w.requests().map(({ visibility }) => visibility)).toStrictEqual(['gm', 'gm']);
    const [truth, told] = (made?.attack.events ?? []).map((event) => ({
      visibility: event.visibility,
      body: bodyOf(event),
    }));
    expect(truth).toMatchObject({
      visibility: 'gm',
      body: { who: { name: 'Sombra' }, label: 'Garras' },
    });
    expect(told?.visibility).toBe('all');
    expect(told?.body.twin).toBe(truth?.body.twin);
    expect(told?.body.who).toBeNull();
    expect(told?.body).not.toHaveProperty('label');
    expect(JSON.stringify(told)).not.toContain(SHADE);
    expect(JSON.stringify(told)).not.toContain('Sombra');
  });

  test('is a failure when a die cannot be rolled', async () => {
    const w = await walk();
    w.dice.failNext('rate_limited');
    expect((await w.along(EAST)).ok).toBe(false);
  });

  test('asks the rules of what the creature that reacts is, which is what they may weigh', async () => {
    const asked: Reactor[] = [];
    const w = await walk({
      policy: {
        ...srdCombat,
        provokes: (_, reactor) => {
          asked.push(reactor);
          return false;
        },
      },
    });
    await w.made(EAST);
    expect(asked[0]?.allowance).toMatchObject({
      movementFeet: w.token(GOB1).speedFeet,
      attacksPerAction: 1,
    });
  });

  test('keeps the order of the initiative when several leave at once, and by id among equals', async () => {
    const w = await walk();
    w.row(GOB1).position = 7;
    w.row(GOB2).position = 3;
    Object.assign(w.token(GOB2), { x: 0, y: 1 });
    Object.assign(w.token(BRAN), { x: 0, y: 6 });
    w.roll(15, 3, 15, 3, 15, 3, 15, 3);
    const south = [
      { x: 1, y: 2 },
      { x: 1, y: 3 },
    ];
    expect(spentBy(await w.made(south))).toStrictEqual([GOB2, GOB1]);
    w.row(GOB1).position = 3;
    (w.combats.combat?.combatants ?? []).reverse();
    expect(spentBy(await w.made(south, { key: 'again' }))).toStrictEqual([GOB1, GOB2]);
  });

  test('reacts once to a walk that leaves its reach twice, since it has one reaction', async () => {
    const w = await walk();
    w.row(GOB2).holdReaction = true;
    w.roll(15, 3, 15, 3);
    const made = await w.made([
      { x: 1, y: 2 },
      { x: 1, y: 3 },
      { x: 1, y: 2 },
      { x: 1, y: 3 },
    ]);
    expect(made?.steps).toBe(4);
    expect(spentBy(made)).toStrictEqual([GOB1]);
    expect(w.requests()).toHaveLength(2);
  });

  test('takes the temporary hit points one attack left to the next, so that they are spent only once', async () => {
    const w = await walk();
    w.fighters.fighters.set(ARIA, { ...aria, temporaryHitPoints: 8 });
    w.roll(15, 3, 15, 3);
    const made = await w.made(EAST);
    expect(made?.tokens.find(({ id }) => id === ARIA)).toMatchObject({ hpCurrent: 8 });
    expect(made?.attack.sheets).toStrictEqual([
      { characterId: 'ch-aria', current: 8, temporary: 0 },
    ]);
  });

  test('keeps the death saves and the conditions of the walker that the attacks did not touch', async () => {
    const w = await walk();
    w.token(ARIA).deathSaves = { successes: 2, failures: 1, stable: false };
    w.roll(15, 3);
    const made = await w.made([
      { x: 1, y: 2 },
      { x: 1, y: 3 },
    ]);
    expect(made?.tokens.find(({ id }) => id === ARIA)).toMatchObject({
      hpCurrent: 5,
      deathSaves: { successes: 2, failures: 1, stable: false },
    });
  });

  test('works the attack out against the creature a copy copies, which are the other tokens of the board', async () => {
    const w = await walk();
    w.token(ARIA).copyOf = BRAN;
    w.fighters.fighters.set(BRAN, { initiativeModifier: 0, attacksPerAction: 1, armorClass: 12 });
    w.roll(15);
    const made = await w.made([
      { x: 1, y: 2 },
      { x: 1, y: 3 },
    ]);
    expect(bodyOf(made?.attack.events[0] as { body: unknown })).toMatchObject({
      what: 'attack',
      outcome: 'hit',
      against: 12,
    });
  });

  test('leaves the key of the attacks to what the walk is when there is none: the combat, the round, the board and the walker', async () => {
    const w = await walk();
    w.row(GOB2).holdReaction = true;
    Object.assign(w.token(GOB2), { x: 0, y: 2 });
    w.roll(15, 3, 15, 3, 15, 3, 15, 3, 15, 3, 15, 3);
    const south = [
      { x: 1, y: 2 },
      { x: 1, y: 3 },
    ];
    const keyOf = async () => (await w.made(south))?.attack.requestKey;
    const first = await keyOf();
    expect(await keyOf()).toBe(first);
    w.boards.board.version += 1;
    const newer = await keyOf();
    expect(newer).not.toBe(first);
    (w.combats.combat as { round: number }).round += 1;
    const later = await keyOf();
    expect([first, newer].includes(later)).toBe(false);
  });
});

describe('a walk next to scenery', () => {
  test('is not answered by townsfolk, whoever walks, and no creature is asked about when none is hostile', async () => {
    const w = await walk();
    w.token(GOB2).side = 'ambient';
    w.roll(15, 3, 15, 3);
    const made = await w.made(
      [
        { x: 2, y: 2 },
        { x: 2, y: 3 },
      ],
      { tokenId: GOB1 },
    );
    expect(spentBy(made)).toStrictEqual([ARIA]);
    const asked = vi.spyOn(w.fighters, 'of');
    for (const id of [GOB1, GOB2, ORC]) w.token(id).side = 'party';
    expect(await w.made(EAST, { key: 'none' })).toBeNull();
    expect(asked).not.toHaveBeenCalled();
  });
});

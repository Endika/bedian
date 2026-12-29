import { describe, expect, test, vi } from 'vitest';
import { setFloor } from '../../../src/application/board/editor/floor';
import type { SizeCategory, Zone } from '../../../src/domain/board/GridMap';
import type { Fighter, FighterAttack } from '../../../src/server/combat/ports';
import { withEdge } from '../../domain/board/moveFixtures';
import { aria, bodyOf, fight, goblin, ok, refused, rollLinesOf } from './fight';
import { ANA, ARIA, BRAN, CAMPAIGN, GM, GOB1, GOB2, SHADE } from './world';

const hands: FighterAttack = {
  source: 'weapon',
  id: 'unarmed-strike',
  name: 'Ataque sin armas',
  bonus: 5,
  reachFeet: 5,
  normalFeet: null,
  longFeet: null,
  damage: [{ dice: '4', damageTypeId: 'bludgeoning' }],
};

const slab: Zone = {
  id: 'losa',
  kind: 'trap',
  name: 'Losa',
  dc: 13,
  skillId: null,
  cells: [40 + 3],
  trap: {
    abilityId: 'dex',
    dc: 13,
    damage: '2d6',
    damageTypeId: 'fire',
    halfOnSuccess: true,
    conditionId: null,
    rearms: false,
  },
};

/** Aria, with bare hands that add 5, beside a goblin that saves with `theirs`. */
async function brawl(theirs: Partial<Fighter> = {}) {
  const w = await fight();
  w.fighters.fighters.set(ARIA, { ...aria, attacks: [...(aria.attacks ?? []), hands] });
  w.fighters.fighters.set(GOB1, { ...goblin, ...theirs });
  const hold = (action = 'grapple', targetId: string | undefined = GOB1, user = ANA) =>
    w.act(user, { kind: 'action', action, ...(targetId !== undefined && { targetId }) });
  return { ...w, hold };
}

describe('a creature that does not save', () => {
  test.each([
    ['grapple', 'grappled', 'Agarre'],
    ['knock-down', 'prone', 'Derribo'],
  ])('against "%s" is %s, for one attack and no harm', async (action, conditionId, label) => {
    const w = await brawl();
    w.roll(12);
    expect(await w.hold(action)).toMatchObject({
      ok: true,
      works: true,
      saves: [{ tokenId: GOB1, total: 12, outcome: 'failure' }],
    });
    expect(w.token(GOB1)).toMatchObject({ conditions: [conditionId], hpCurrent: 30 });
    expect(w.row(ARIA)).toMatchObject({ attacksMade: 1, actionUsed: true, bonusUsed: false });
    const [said] = w.lines();
    expect(bodyOf(said as never)).toMatchObject({
      what: 'action',
      action_id: action,
      who: { token_id: ARIA },
    });
    expect(bodyOf(rollLinesOf(w.lines())[0] as never)).toMatchObject({ label, what: 'save' });
  });
});

test('a creature that reaches 8 and what the bare hands add gets away, and the attack is spent', async () => {
  const w = await brawl();
  w.roll(13);
  expect(await w.hold()).toMatchObject({ works: false, saves: [{ outcome: 'success' }] });
  expect(w.token(GOB1).conditions).toStrictEqual([]);
  expect(w.row(ARIA).attacksMade).toBe(1);
});

test('it takes one attack of the action each time, until none is left', async () => {
  const w = await brawl();
  w.roll(1, 1);
  ok(await w.hold('grapple'));
  ok(await w.hold('knock-down'));
  expect(w.token(GOB1).conditions).toStrictEqual(['grappled', 'prone']);
  expect(await w.hold('grapple', GOB1)).toStrictEqual(refused('already_active'));
  w.token(GOB1).conditions = [];
  expect(await w.hold('grapple', GOB1)).toStrictEqual(refused('nothing_left'));
});

describe('the ability of the save', () => {
  const rolls = async (theirs: Partial<Fighter>, change: (w: World) => void = () => undefined) => {
    const w = await brawl(theirs);
    change(w);
    w.roll(10, 10);
    ok(await w.hold());
    return w.requests()[0]?.spec;
  };
  type World = Awaited<ReturnType<typeof brawl>>;

  test('is the best of Strength and Dexterity', async () => {
    expect(await rolls({ saveBonuses: { str: 1, dex: 3, con: 9 } })).toBe('1d20+3');
    expect(await rolls({ saveBonuses: { str: 4, dex: 3 } })).toBe('1d20+4');
    expect(await rolls({ saveBonuses: { dex: -1 } })).toBe('1d20+0');
  });

  test('counts the dodge that helps Dexterity', async () => {
    const dodge = (w: World) => Object.assign(w.row(GOB1), { dodging: true });
    expect(await rolls({ saveBonuses: { str: 4, dex: 0 } }, dodge)).toBe('2d20kh1+0');
    expect(await rolls({ saveBonuses: { str: 5, dex: 0 } }, dodge)).toBe('1d20+5');
    expect(await rolls({ saveBonuses: { str: 6, dex: 0 } }, dodge)).toBe('1d20+6');
  });

  test('counts what hampers Dexterity', async () => {
    const bound = (w: World) => Object.assign(w.token(GOB1), { conditions: ['restrained'] });
    expect(await rolls({ saveBonuses: { str: 0, dex: 4 } }, bound)).toBe('1d20+0');
    expect(await rolls({ saveBonuses: { str: 0, dex: 6 } }, bound)).toBe('2d20kl1+6');
  });
});

describe('whom it reaches', () => {
  const sized = async (category: SizeCategory) => {
    const w = await brawl();
    w.token(GOB1).category = category;
    w.roll(1);
    return w.hold();
  };

  test('is somebody one size bigger at most', async () => {
    expect(await sized('tiny')).toMatchObject({ works: true });
    expect(await sized('large')).toMatchObject({ works: true });
    expect(await sized('huge')).toStrictEqual(refused('too_big'));
  });

  test('is somebody within reach, with no wall between', async () => {
    const w = await brawl();
    expect(await w.hold('grapple', GOB2)).toStrictEqual(refused('out_of_range'));
    w.boards.board.map = withEdge(
      w.boards.board.map,
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { kind: 'wall' },
    );
    expect(await w.hold()).toStrictEqual(refused('no_line_of_sight'));
    expect(w.requests()).toHaveLength(0);
  });

  test('is somebody else, on their feet, that who acts knows of', async () => {
    const w = await brawl();
    expect(await w.hold('grapple', ARIA)).toStrictEqual(refused('invalid_target'));
    expect(await w.act(ANA, { kind: 'action', action: 'grapple' })).toStrictEqual(
      refused('target_not_found'),
    );
    Object.assign(w.token(SHADE), { x: 0, y: 0, hidden: true });
    expect(await w.hold('grapple', SHADE)).toStrictEqual(refused('target_not_found'));
    w.token(GOB1).copyOf = GOB2;
    expect(await w.hold()).toStrictEqual(refused('invalid_target'));
    Object.assign(w.token(GOB1), { copyOf: null, hpCurrent: 0 });
    expect(await w.hold()).toStrictEqual(refused('invalid_target'));
  });

  test('is one that hides too, for the game master', async () => {
    const w = await brawl();
    Object.assign(w.token(SHADE), { x: 0, y: 0, hidden: true });
    w.roll(1);
    expect(await w.hold('grapple', SHADE, GM)).toMatchObject({ works: true });
    // It is not in the order, so it does not dodge.
    expect(w.requests()[0]?.spec).toBe('1d20+0');
  });
});

test('a creature with no bare hands to strike with holds nobody', async () => {
  const w = await brawl();
  w.fighters.fighters.set(ARIA, aria);
  expect(await w.hold()).toStrictEqual(refused('unknown_attack'));
  const { attacks: _, ...unarmed } = aria;
  w.fighters.fighters.set(ARIA, unarmed);
  expect(await w.hold()).toStrictEqual(refused('unknown_attack'));
});

test('who cannot act holds nobody', async () => {
  const w = await brawl();
  w.token(ARIA).conditions = ['stunned'];
  expect(await w.hold()).toStrictEqual(refused('cannot_act'));
});

test('a creature that cannot resist is held with no roll', async () => {
  const w = await brawl();
  w.token(GOB1).conditions = ['paralyzed'];
  expect(await w.hold()).toMatchObject({ works: true, saves: [{ total: null }] });
  expect(w.requests()).toHaveLength(0);
});

test('nothing is spent when the dice fail', async () => {
  const w = await brawl();
  w.dice.failNext('unavailable');
  expect(await w.hold()).toStrictEqual(refused('unavailable'));
  expect(w.row(ARIA).attacksMade).toBe(0);
});

describe('a push', () => {
  test('moves whom it is done to one cell further, with the attack and no condition', async () => {
    const w = await brawl();
    Object.assign(w.token(GOB2), { x: 9 });
    w.roll(12);
    expect(await w.hold('push')).toMatchObject({ works: true, moved: true });
    expect(w.token(GOB1)).toMatchObject({ x: 3, y: 1, conditions: [] });
    expect(w.row(ARIA).attacksMade).toBe(1);
  });

  test('moves nobody who saves, and says nothing of it', async () => {
    const w = await brawl();
    w.roll(13);
    const reply = await w.hold('push');
    expect(reply).toMatchObject({ works: false });
    expect(reply).not.toHaveProperty('moved');
    expect(w.token(GOB1)).toMatchObject({ x: 2, y: 1 });
  });

  test('says that nothing gave way', async () => {
    const w = await brawl();
    const { map } = w.boards.board;
    w.boards.board.map = {
      ...map,
      terrain: map.terrain.map((one, index) => (index % map.width === 3 ? 'impassable' : one)),
    };
    w.roll(12);
    expect(await w.hold('push')).toMatchObject({ works: true, moved: false });
    expect(w.token(GOB1)).toMatchObject({ x: 2, y: 1 });
  });

  test('is of no other of them', async () => {
    const w = await brawl();
    w.roll(12);
    expect(await w.hold('knock-down')).not.toHaveProperty('moved');
    expect(w.token(GOB1)).toMatchObject({ x: 2, y: 1 });
  });

  test('sets off the trap it sends them onto, whose numbers players are not told', async () => {
    const onto = async (roll: number, act: (w: Awaited<ReturnType<typeof brawl>>) => unknown) => {
      const w = await brawl();
      Object.assign(w.token(GOB2), { x: 9 });
      w.boards.board.map = { ...w.boards.board.map, zones: [slab] };
      w.roll(roll);
      return { reply: await act(w), hurt: w.traps.effects.map(({ request }) => request.tokenId) };
    };
    const byMaster = (w: Awaited<ReturnType<typeof brawl>>) =>
      w.ai.act(CAMPAIGN, w.nextKey(), ARIA, { kind: 'action', action: 'push', targetId: GOB1 });
    expect(await onto(12, byMaster)).toMatchObject({
      reply: { moved: true, trap: { name: 'Losa', harm: {} } },
      hurt: [GOB1],
    });
    const played = await onto(12, (w) => w.hold('push'));
    expect(played).toMatchObject({ reply: { ok: true, moved: true }, hurt: [GOB1] });
    expect(played.reply).not.toHaveProperty('trap');
    const saved = await onto(13, byMaster);
    expect(saved.hurt).toStrictEqual([]);
    expect(saved.reply).not.toHaveProperty('trap');
  });
});

describe('a push over the edge of a chasm', () => {
  type World = Awaited<ReturnType<typeof brawl>>;
  /** Aria at (1, 1), the goblin at (2, 1) and the chasm from (3, 1) on. */
  const edge = async (change: (w: World) => void = () => undefined, theirs?: Partial<Fighter>) => {
    const w = await brawl(theirs);
    Object.assign(w.token(GOB2), { x: 9 });
    w.boards.board.map = setFloor(w.boards.board.map, [43, 44], 'chasm');
    change(w);
    return w;
  };

  test('takes 3d6 and leaves whom it is done to lying down there, all in one write', async () => {
    const w = await edge();
    w.roll(12, 11);
    expect(await w.hold('push')).toMatchObject({
      works: true,
      moved: true,
      fall: { feet: 30, tokenId: GOB1, damage: 11 },
    });
    expect(w.requests().map(({ spec }) => spec)).toStrictEqual(['1d20+0', '3d6']);
    expect(w.token(GOB1)).toMatchObject({ x: 3, y: 1, hpCurrent: 19, conditions: ['prone'] });
    const told = w.lines().map((line) => bodyOf(line));
    expect(told).toContainEqual(
      expect.objectContaining({ what: 'damage', amount: 11, damage_type_id: 'bludgeoning' }),
    );
    expect(told).toContainEqual(
      expect.objectContaining({ what: 'condition_on', condition_id: 'prone' }),
    );
  });

  test('may be the end of it', async () => {
    const w = await edge((one) => {
      one.token(GOB1).hpCurrent = 5;
    });
    w.roll(12, 11);
    expect(await w.hold('push')).toMatchObject({ fall: { fell: 'down' } });
    expect(w.token(GOB1).hpCurrent).toBe(0);
  });

  test('takes the hit points of a character off its sheet', async () => {
    const w = await edge((one) => {
      Object.assign(one.token(GOB1), { x: 9 });
      Object.assign(one.token(BRAN), { x: 2, hpCurrent: 20, hpMax: 20 });
    });
    w.roll(1, 11);
    const apply = vi.spyOn(w.combats, 'apply');
    ok(await w.hold('push', BRAN));
    expect(apply.mock.calls[0]?.[0]).toMatchObject({
      tokens: [{ id: BRAN, to: { x: 3, y: 1 }, hpCurrent: 9 }],
      sheets: [{ current: 9 }],
    });
  });

  test('leaves standing whoever takes nothing from it', async () => {
    const immune = { immunities: ['bludgeoning'], resistances: [], vulnerabilities: [] };
    const w = await edge(undefined, { defences: immune });
    w.roll(12, 11);
    const apply = vi.spyOn(w.combats, 'apply');
    expect(await w.hold('push')).toMatchObject({ fall: { damage: 0 } });
    expect(apply.mock.calls[0]?.[0]).toMatchObject({
      tokens: [{ id: GOB1, to: { x: 3, y: 1 } }],
      sheets: [],
    });
    expect(Object.keys(apply.mock.calls[0]?.[0].tokens[0] ?? {}).sort()).toStrictEqual([
      'id',
      'to',
    ]);
    expect(w.token(GOB1)).toMatchObject({ x: 3, hpCurrent: 30, conditions: [] });
  });

  test('is no second fall for who is down there already', async () => {
    const w = await edge((one) => {
      Object.assign(one.token(ARIA), { x: 2 });
      Object.assign(one.token(GOB1), { x: 3 });
    });
    w.roll(12);
    const apply = vi.spyOn(w.combats, 'apply');
    const reply = await w.hold('push');
    expect(reply).toMatchObject({ moved: true });
    expect(reply).not.toHaveProperty('fall');
    const [written] = apply.mock.calls[0] ?? [];
    expect(written?.sheets).toStrictEqual([]);
    expect(written?.events.every((event) => typeof event === 'object')).toBe(true);
    expect(w.token(GOB1)).toMatchObject({ x: 4, hpCurrent: 30, conditions: [] });
  });

  test('rolls in secret for somebody the group cannot see', async () => {
    for (const hidden of [false, true]) {
      const w = await edge((one) => {
        one.token(GOB1).hidden = hidden;
      });
      w.roll(12, 11);
      ok(await w.hold('push', GOB1, GM));
      expect(w.requests().at(-1)).toMatchObject({
        spec: '3d6',
        visibility: hidden ? 'gm' : 'public',
      });
    }
  });

  test('writes nothing when its dice fail', async () => {
    const w = await edge();
    w.roll(12);
    w.dice.failOnRequest(w.dice.requests.length + 2, 'unavailable');
    expect(await w.hold('push')).toStrictEqual(refused('unavailable'));
    expect(w.token(GOB1)).toMatchObject({ x: 2, hpCurrent: 30 });
  });
});

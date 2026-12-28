import { describe, expect, test } from 'vitest';
import type { BoardToken } from '../../../src/domain/board/BoardToken';
import { CONCENTRATING } from '../../../src/domain/board/tokenConditions';
import {
  type LastingEffect,
  reaches,
  readLastingEffect,
} from '../../../src/server/combat/lastingEffects';
import { withWall } from '../../domain/board/moveFixtures';
import { ANA, ARIA, BRAN, CAMPAIGN, cast, GM, GOB1, GOB2, KEY, KEY2, ORC, world } from './world';

const WALL: LastingEffect = {
  name: 'Muro de fuego',
  when: 'end',
  save: { abilityId: 'dex', dc: 15 },
  damage: { dice: '5d8', damageTypeId: 'fire' },
  halfOnSuccess: true,
  conditionId: null,
  reach: { targetIds: [ARIA, BRAN, GOB1, GOB2, ORC] },
  spares: [],
};

describe('an effect that lasts, as it is sent or stored', () => {
  test('is read whole, whatever it reaches', () => {
    expect(readLastingEffect(WALL)).toStrictEqual(WALL);
    const area = { shape: 'line', x: 1, y: 2, feet: 60, aim: { x: 5, y: 2 } };
    for (const reach of [
      { aroundFeet: 1 },
      { aroundFeet: 60 },
      { area, beyondFeet: 0 },
      { area, beyondFeet: 60 },
    ]) {
      expect(readLastingEffect({ ...WALL, when: 'start', reach })).toStrictEqual({
        ...WALL,
        when: 'start',
        reach,
      });
    }
  });

  test('hurts, or gives a condition, or both', () => {
    const conditionId = 'restrained';
    expect(readLastingEffect({ ...WALL, damage: null, conditionId })).not.toBeNull();
    expect(readLastingEffect({ ...WALL, conditionId })).not.toBeNull();
    expect(readLastingEffect({ ...WALL, save: null })).not.toBeNull();
    expect(readLastingEffect({ ...WALL, damage: null })).toBeNull();
  });

  test.each([
    ['nothing', null],
    ['no name', { ...WALL, name: '' }],
    ['another moment', { ...WALL, when: 'middle' }],
    ['a save against no ability', { ...WALL, save: { abilityId: 'luck', dc: 15 } }],
    ['a difficulty out of bounds', { ...WALL, save: { abilityId: 'dex', dc: 101 } }],
    ['damage that is no dice', { ...WALL, damage: { dice: 'much', damageTypeId: 'fire' } }],
    ['nobody to reach', { ...WALL, reach: { targetIds: [] } }],
    ['no reach', { ...WALL, reach: null }],
    ['a reach of nothing', { ...WALL, reach: { aroundFeet: 0 } }],
    ['too far around', { ...WALL, reach: { aroundFeet: 61 } }],
    ['an area with no place', { ...WALL, reach: { area: { shape: 'sphere' }, beyondFeet: 0 } }],
    [
      'too far beyond',
      { ...WALL, reach: { area: { shape: 'sphere', x: 1, y: 1, feet: 5 }, beyondFeet: 61 } },
    ],
    ['somebody spared who is nobody', { ...WALL, spares: ['x'] }],
  ])('is refused with %s', (_, effect) => {
    expect(readLastingEffect(effect)).toBeNull();
  });
});

describe('whom it reaches', () => {
  const { map } = world().boards.board;
  const at = (id: string, x: number, y: number): BoardToken => ({
    ...(cast().find((token) => token.id === id) as BoardToken),
    x,
    y,
  });
  const caster = at(ARIA, 1, 1);
  const who = (effect: Partial<LastingEffect>, token: BoardToken, ground = map) =>
    reaches(ground, { ...WALL, ...effect }, caster, token);

  test('the ones it names, wherever they are', () => {
    expect(who({ reach: { targetIds: [ORC] } }, at(ORC, 5, 5))).toBe(true);
    expect(who({ reach: { targetIds: [ORC] } }, at(BRAN, 1, 2))).toBe(false);
  });

  test('those near its caster, but not the caster', () => {
    const reach = { aroundFeet: 5 };
    expect(who({ reach }, at(ORC, 2, 1))).toBe(true);
    expect(who({ reach }, at(ORC, 3, 1))).toBe(false);
    expect(who({ reach }, caster)).toBe(false);
  });

  test('those in its area, the caster too, and those this near to it', () => {
    const area = { shape: 'cube', x: 1, y: 1, feet: 5 } as const;
    expect(who({ reach: { area, beyondFeet: 0 } }, caster)).toBe(true);
    expect(who({ reach: { area, beyondFeet: 0 } }, at(ORC, 3, 1))).toBe(false);
    expect(who({ reach: { area, beyondFeet: 10 } }, at(ORC, 3, 1))).toBe(true);
    expect(who({ reach: { area, beyondFeet: 5 } }, at(ORC, 4, 1))).toBe(false);
    const wide = { ...area, feet: 15 };
    expect(who({ reach: { area: wide, beyondFeet: 0 } }, caster)).toBe(true);
  });

  test('nobody behind a wall, though a line of fire burns all along it', () => {
    let walled = map;
    for (let y = 0; y < map.height; y += 1) walled = withWall(walled, { x: 1, y }, { x: 2, y });
    const near = at(ORC, 2, 1);
    expect(who({ reach: { aroundFeet: 5 } }, near, walled)).toBe(false);
    const ball = { shape: 'cube', x: 1, y: 1, feet: 5 } as const;
    expect(who({ reach: { area: ball, beyondFeet: 5 } }, near)).toBe(true);
    expect(who({ reach: { area: ball, beyondFeet: 5 } }, near, walled)).toBe(false);
    const wide = { ...ball, feet: 15 };
    expect(who({ reach: { area: wide, beyondFeet: 0 } }, near, walled)).toBe(false);
    const line = { shape: 'line', x: 1, y: 1, feet: 20, aim: { x: 1, y: 2 } } as const;
    const corner = withWall(map, { x: 1, y: 1 }, { x: 2, y: 1 });
    expect(who({ reach: { area: line, beyondFeet: 5 } }, at(ORC, 2, 4), corner)).toBe(true);
  });

  test('never the ones it spares', () => {
    expect(who({ spares: [ORC] }, at(ORC, 2, 1))).toBe(false);
  });
});

describe('the turns go by', () => {
  /** Aria (1), the goblins (2), Bran (3) and the orc (4), then the dice of the effects. */
  async function begun(effect: Partial<LastingEffect>, dice: number[], casterId = ORC) {
    const tokens = cast().map((token) =>
      token.id === casterId ? { ...token, conditions: [CONCENTRATING] } : token,
    );
    const w = world({ tokens, naturals: [20, 10, 15, 5, ...dice] });
    const tokenIds = [ARIA, BRAN, GOB1, GOB2, ORC];
    await w.start(GM, { campaignId: CAMPAIGN, requestKey: KEY, tokenIds });
    w.kept.push({ casterId, effect: { ...WALL, ...effect } });
    const end = (position: number, user = GM) =>
      w.endTurn(user, { campaignId: CAMPAIGN, requestKey: KEY2, round: 1, position });
    const asked = () => w.dice.requests.slice(4).map(({ spec }) => spec);
    return { ...w, end, asked };
  }
  const turn = (position: number, round = 1) => ({ ok: true, ended: false, round, position });

  test('one that ends is hurt by what acts then, half on a success', async () => {
    const w = await begun({}, [9, 15]);
    expect(await w.end(1, ANA)).toStrictEqual(turn(2));
    expect(w.token(ARIA).hpCurrent).toBe(6);
    expect(w.token(GOB1).hpCurrent).toBe(7);
    expect(w.asked()).toStrictEqual(['5d8', '1d20+0']);
    expect(w.combats.events.map(({ body }) => JSON.stringify(body)).join()).toContain(
      'Muro de fuego',
    );
  });

  test('one that begins is hurt by what acts then, each creature of a group on its own', async () => {
    const w = await begun({ when: 'start' }, [4, 1, 5, 1]);
    expect(await w.end(1)).toStrictEqual(turn(2));
    expect([GOB1, GOB2, ARIA].map((id) => w.token(id).hpCurrent)).toStrictEqual([3, 2, 10]);
  });

  test('whoever falls as its turn begins does not act', async () => {
    const w = await begun({ when: 'start' }, [40, 1, 40, 1, 1, 20]);
    expect(await w.end(1)).toStrictEqual(turn(3));
    expect([GOB1, GOB2].map((id) => w.token(id).hpCurrent)).toStrictEqual([0, 0]);
    expect(w.token(BRAN).hpCurrent).toBe(12);
  });

  test('one that is down is left alone', async () => {
    const w = await begun({ when: 'start' }, [4, 1]);
    w.token(GOB1).hpCurrent = 0;
    expect(await w.end(1)).toStrictEqual(turn(2));
    expect(w.token(GOB2).hpCurrent).toBe(3);
  });

  test('with no save, nobody rolls and it is taken whole', async () => {
    const w = await begun({ save: null }, [4]);
    await w.end(1);
    expect(w.token(ARIA).hpCurrent).toBe(6);
    expect(w.asked()).toStrictEqual(['5d8']);
  });

  test('a failure gives its condition, and no damage when it has none', async () => {
    const w = await begun({ damage: null, conditionId: 'restrained' }, [1]);
    await w.end(1);
    expect(w.token(ARIA)).toMatchObject({ hpCurrent: 10, conditions: ['restrained'] });
  });

  test('a condition that is there already and asks for no save writes nothing', async () => {
    const w = await begun({ save: null, damage: null, conditionId: 'restrained' }, []);
    w.token(ARIA).conditions = ['restrained'];
    const keys = w.combats.keys.length;
    expect(await w.end(1)).toStrictEqual(turn(2));
    expect(w.combats.keys).toHaveLength(keys);
  });

  test('whoever dodges saves with advantage', async () => {
    const w = await begun({}, [4, 20]);
    const row = w.combats.combat?.combatants.find(({ tokenId }) => tokenId === ARIA);
    Object.assign(row ?? {}, { dodging: true });
    await w.end(1);
    expect(w.asked()[1]).toContain('2d20');
  });

  test('somebody else who dodges gives it no advantage', async () => {
    const w = await begun({}, [4, 1]);
    const row = w.combats.combat?.combatants.find(({ tokenId }) => tokenId === BRAN);
    Object.assign(row ?? {}, { dodging: true });
    await w.end(1);
    expect(w.asked()).toStrictEqual(['5d8', '1d20+0']);
  });

  test('nobody is touched out of its reach, nor by one who no longer keeps it up or has gone', async () => {
    const far = await begun({ reach: { targetIds: [ORC] } }, []);
    expect(await far.end(1)).toStrictEqual(turn(2));
    const broken = await begun({}, []);
    broken.token(ORC).conditions = [];
    expect(await broken.end(1)).toStrictEqual(turn(2));
    expect(far.token(ARIA).hpCurrent).toBe(10);
    expect(broken.token(ARIA).hpCurrent).toBe(10);
  });

  test('those it does not reach do not keep it from the rest', async () => {
    const first = await begun({ when: 'start', reach: { targetIds: [GOB2] } }, [4, 1]);
    expect(await first.end(1)).toStrictEqual(turn(2));
    expect([GOB1, GOB2].map((id) => first.token(id).hpCurrent)).toStrictEqual([7, 3]);
    const last = await begun({ when: 'start', reach: { targetIds: [GOB1] } }, [40, 1]);
    last.token(GOB2).hpCurrent = 0;
    expect(await last.end(1)).toStrictEqual(turn(3));
  });

  test('a creature, a caster or a board that goes away meanwhile is let be', async () => {
    for (const gone of [ARIA, ORC, null]) {
      const w = await begun({}, []);
      const load = w.boards.load;
      let looks = 0;
      w.boards.load = async (boardId) => {
        const board = await load(boardId);
        looks += 1;
        if (looks !== 2 || !board) return board;
        return gone === null
          ? null
          : { ...board, tokens: board.tokens.filter(({ id }) => id !== gone) };
      };
      expect(await w.end(1)).toStrictEqual(turn(2));
      expect(looks).toBeGreaterThan(1);
    }
  });

  test('a turn passed again after a crash does not hurt twice', async () => {
    const w = await begun({}, [4, 1]);
    w.combats.crashOn('advance');
    await expect(w.end(1)).rejects.toThrow('advance crashed');
    expect(w.token(ARIA).hpCurrent).toBe(6);
    expect(await w.end(1)).toStrictEqual(turn(2));
    expect(w.token(ARIA).hpCurrent).toBe(6);
    expect(w.asked()).toStrictEqual(['5d8', '1d20+0']);
  });

  test('is worked out again when the board moves under it, once', async () => {
    const w = await begun({}, [4, 1]);
    w.combats.beforeApply(() => {
      w.boards.board.version += 1;
    });
    expect(await w.end(1)).toStrictEqual(turn(2));
    expect(w.token(ARIA).hpCurrent).toBe(6);
    const restless = await begun({}, [4, 1]);
    let tries = 0;
    restless.combats.apply = async () => {
      tries += 1;
      return { applied: false, reason: 'stale' };
    };
    expect(await restless.end(1)).toStrictEqual({ ok: false, error: 'unavailable' });
    expect(tries).toBe(2);
    expect(restless.combats.combat?.position).toBe(1);
  });

  test('goes on when another request did it first', async () => {
    const w = await begun({}, [4, 1]);
    w.combats.apply = async () => ({ applied: false, reason: 'replayed' });
    expect(await w.end(1)).toStrictEqual(turn(2));
  });

  test('stops where the turn is when somebody else passed it, or ended the combat', async () => {
    const moved = await begun({}, [4, 1]);
    moved.combats.apply = async () => {
      Object.assign(moved.combats.combat ?? {}, { position: 3 });
      return { applied: false, reason: 'turn_moved' };
    };
    expect(await moved.end(1)).toStrictEqual(turn(3));
    const over = await begun({}, [4, 1]);
    const apply = over.combats.apply;
    over.combats.apply = async (input) => {
      const done = await apply(input);
      over.combats.combat = null;
      return done;
    };
    expect(await over.end(1)).toStrictEqual({ ok: true, ended: true });
  });

  test('says why when the dice cannot be rolled, as a turn ends or begins', async () => {
    const ends = await begun({}, []);
    ends.dice.failNext('rate_limited');
    expect(await ends.end(1)).toStrictEqual({ ok: false, error: 'rate_limited' });
    const begins = await begun({ when: 'start' }, []);
    begins.dice.failNext('rate_limited');
    expect(await begins.end(1)).toStrictEqual({ ok: false, error: 'rate_limited' });
  });

  test('ends the combat when the last foe falls to it', async () => {
    const w = await begun({ reach: { targetIds: [ORC] }, when: 'start' }, [40, 1], ARIA);
    for (const id of [GOB1, GOB2]) w.token(id).hpCurrent = 0;
    expect(await w.end(1)).toStrictEqual(turn(3));
    expect(await w.end(3)).toStrictEqual({ ok: true, ended: true });
  });
});

import { describe, expect, test, vi } from 'vitest';
import { areaCells } from '../../../src/domain/board/areaCells';
import type { GridMap } from '../../../src/domain/board/GridMap';
import { srdCombat } from '../../../src/domain/mechanics/srd/srdCombat';
import { withEdge } from '../../domain/board/moveFixtures';
import { caster, llamarada } from './caster';
import { bodyOf, goblin, ok, refused, rollLinesOf } from './fight';
import { ARIA, BRAN, GOB1, GOB2, SHADE } from './world';

const custom = (what: object) => ({ custom: { abilityId: 'dex', dc: 20, ...what } });

describe('who a saving throw may be asked of', () => {
  test('is a creature that is up, not one that is down', async () => {
    const w = await caster();
    w.token(GOB2).hpCurrent = 0;
    expect(await w.cast([GOB2])).toStrictEqual(refused('invalid_target'));
    expect(w.requests()).toHaveLength(0);
  });
});

test('a saving throw is rolled with advantage by who has something for that ability', async () => {
  const w = await caster();
  w.fighters.fighters.set(ARIA, {
    initiativeModifier: 0,
    attacksPerAction: 1,
    saveAdvantages: ['dex'],
  });
  w.roll(5, 5, 5, 5);
  ok(await w.cast([ARIA], custom({})));
  expect(w.requests().at(-1)).toMatchObject({ purpose: 'Salvación', spec: '2d20kh1+0' });
});

describe('the damage of a saving throw', () => {
  test('is rolled in the name of the caster the group sees, and of none it does not', async () => {
    const seen = await caster();
    seen.roll(10, 5);
    ok(await seen.cast([ARIA]));
    expect(seen.requests()[0]).toMatchObject({ purpose: 'Daño de Goblin', visibility: 'public' });
    const hidden = await caster();
    hidden.token(GOB1).hidden = true;
    hidden.roll(10, 5);
    ok(await hidden.cast([ARIA]));
    expect(hidden.requests()[0]).toMatchObject({ purpose: 'Daño', visibility: 'gm' });
  });

  test('is never below nothing, however low the dice and the modifier', async () => {
    const w = await caster();
    w.roll(2, 1);
    const reply = await w.cast([ARIA], custom({ damage: '1d4-9', damageTypeId: 'fire' }));
    expect(reply).toMatchObject({ saves: [{ outcome: 'failure', damage: 0 }] });
    expect(w.token(ARIA).hpCurrent).toBe(10);
  });

  test('is halved to the number below on a success', async () => {
    const w = await caster();
    w.roll(11, 15);
    expect(await w.cast([ARIA])).toMatchObject({ saves: [{ outcome: 'success', damage: 5 }] });
    expect(w.token(ARIA).hpCurrent).toBe(5);
  });

  test('is the sum of all its types, each after the defences of the target', async () => {
    const w = await caster();
    const damage = [
      { dice: '4', damageTypeId: 'fire' },
      { dice: '3', damageTypeId: 'cold' },
    ];
    w.fighters.fighters.set(GOB1, { ...goblin, saves: [{ ...llamarada, damage }] });
    w.roll(1);
    expect(await w.cast([ARIA])).toMatchObject({ saves: [{ outcome: 'failure', damage: 7 }] });
    expect(w.token(ARIA).hpCurrent).toBe(3);
  });

  test('writes no change to a target whose defences leave nothing of it', async () => {
    const w = await caster();
    w.fighters.fighters.set(BRAN, {
      initiativeModifier: 0,
      attacksPerAction: 1,
      defences: { immunities: ['fire'], resistances: [], vulnerabilities: [] },
    });
    const real = w.combats.apply;
    const written: unknown[] = [];
    w.combats.apply = async (input) => {
      written.push(input.tokens, input.sheets);
      return real(input);
    };
    w.roll(10, 1);
    ok(await w.cast([BRAN]));
    expect(written).toStrictEqual([[], []]);
  });

  test('puts a character that falls to the ground unconscious, whatever the effect gives', async () => {
    const w = await caster();
    w.roll(10, 5);
    await w.cast([ARIA]);
    expect(w.token(ARIA).conditions).toStrictEqual(['unconscious']);
  });
});

describe('the condition of a saving throw', () => {
  const frightening = (what: object = {}) => custom({ dc: 10, conditionId: 'frightened', ...what });
  const conditionLines = (w: Awaited<ReturnType<typeof caster>>) =>
    w
      .lines()
      .filter(({ body }) => bodyOf({ body }).what === 'condition_on')
      .map(({ body }) => bodyOf({ body }).condition_id);

  test('is not given, nor told, to one that saves', async () => {
    const w = await caster();
    w.roll(19);
    await w.cast([ARIA], frightening());
    expect(w.token(ARIA).conditions).toStrictEqual([]);
    expect(conditionLines(w)).toStrictEqual([]);
  });

  test('is not given to one that saves and falls from the half of the damage', async () => {
    const w = await caster();
    w.roll(19);
    await w.cast([ARIA], frightening({ damage: '30', damageTypeId: 'fire', halfOnSuccess: true }));
    expect(w.token(ARIA)).toMatchObject({ hpCurrent: 0, conditions: ['unconscious'] });
    expect(conditionLines(w)).toStrictEqual(['unconscious']);
  });

  test('is kept once for one that has it already and falls', async () => {
    const w = await caster();
    Object.assign(w.token(ARIA), { conditions: ['frightened'], hpCurrent: 2 });
    w.roll(1);
    await w.cast([ARIA], frightening({ dc: 30, damage: '5', damageTypeId: 'fire' }));
    expect(w.token(ARIA).conditions).toStrictEqual(['frightened', 'unconscious']);
    expect(conditionLines(w)).toStrictEqual(['unconscious']);
  });

  test('is not told twice when the fall gives it as well', async () => {
    const w = await caster();
    Object.assign(w.token(ARIA), { hpCurrent: 2 });
    w.roll(1);
    await w.cast(
      [ARIA],
      frightening({ conditionId: 'unconscious', damage: '5', damageTypeId: 'fire' }),
    );
    expect(w.token(ARIA).conditions).toStrictEqual(['unconscious']);
  });

  test('says nothing of damage when it has none', async () => {
    const w = await caster();
    w.roll(2);
    expect(await w.cast([ARIA], frightening())).toStrictEqual({
      ok: true,
      round: 1,
      position: expect.any(Number),
      saves: [{ tokenId: ARIA, total: 4, natural: 2, outcome: 'failure' }],
    });
  });
});

describe('what a saving throw gives away', () => {
  test('is not the name of the effect of a creature in disguise, which the group sees', async () => {
    const w = await caster();
    w.token(GOB1).cover = { label: 'Mercader', side: 'neutral', portrait: null };
    w.roll(10, 5);
    await w.cast([ARIA]);
    const [gm, all] = rollLinesOf(w.lines());
    expect(bodyOf(gm as never)).toMatchObject({ label: 'Llamarada' });
    expect(bodyOf(all as never)).not.toHaveProperty('label');
  });
});

describe('the effect that is asked for', () => {
  test('is none for a creature whose stat block has no saves at all', async () => {
    const w = await caster();
    w.fighters.fighters.delete(GOB1);
    expect(await w.cast([ARIA])).toStrictEqual(refused('unknown_attack'));
  });

  test('is called an effect when it is made up, and asks the rules as a creature with one attack', async () => {
    const w = await caster();
    const allowance = vi.spyOn(srdCombat, 'allowance');
    w.roll(10);
    ok(await w.cast([ARIA], custom({ dc: 1 })));
    const [first] = allowance.mock.calls;
    expect(first?.[0]).toStrictEqual({ speedFeet: w.token(GOB1).speedFeet, attacksPerAction: 1 });
    allowance.mockRestore();
    const [all] = w.lines().filter(({ visibility }) => visibility === 'all');
    expect(bodyOf(all as never)).toMatchObject({ what: 'save', label: 'Efecto' });
  });
});

describe('the roll of each saving throw', () => {
  test('is a saving throw told to the group when it sees who rolls it, and to nobody else when it does not', async () => {
    const w = await caster();
    w.roll(10, 5, 5);
    ok(await w.cast([ARIA, SHADE]));
    expect(
      w
        .requests()
        .slice(1)
        .map(({ purpose, visibility }) => [purpose, visibility]),
    ).toStrictEqual([
      ['Salvación', 'public'],
      ['Salvación', 'gm'],
    ]);
  });

  test('is a plain one for a creature that is not in the combat, and so not dodging', async () => {
    const w = await caster();
    w.roll(10, 5);
    ok(await w.cast([SHADE]));
    expect(w.requests().at(-1)?.spec).toBe('1d20+0');
  });

  test('names who rolls it to the group', async () => {
    const w = await caster();
    w.roll(10, 5);
    await w.cast([ARIA]);
    const [line] = rollLinesOf(w.lines());
    expect(bodyOf(line as never)).toMatchObject({ who: { token_id: ARIA, name: 'Aria' } });
  });
});

describe('what a saving throw writes', () => {
  test('is no change at all when it takes nothing and gives nothing', async () => {
    const w = await caster();
    const real = w.combats.apply;
    const seen: unknown[] = [];
    w.combats.apply = async (input) => {
      seen.push(input.tokens, input.sheets);
      return real(input);
    };
    w.roll(19);
    ok(await w.cast([ARIA], custom({ dc: 5 })));
    expect(seen).toStrictEqual([[], []]);
  });

  test('is the hit points alone of a creature that is hurt and does not fall', async () => {
    const w = await caster();
    const real = w.combats.apply;
    const seen: unknown[] = [];
    w.combats.apply = async (input) => {
      seen.push(input.tokens);
      return real(input);
    };
    w.roll(1);
    ok(await w.cast([GOB2], custom({ damage: '3', damageTypeId: 'fire' })));
    expect(seen).toStrictEqual([[{ id: GOB2, hpCurrent: 27 }]]);
  });

  test('is the fall of a dying character as a blow that is not a critical one', async () => {
    const w = await caster();
    Object.assign(w.token(ARIA), { hpCurrent: 0 });
    w.roll(1);
    await w.cast([ARIA], custom({ damage: '3', damageTypeId: 'fire' }));
    expect(w.token(ARIA).deathSaves).toMatchObject({ failures: 1 });
  });
});

describe('the area of a saving throw', () => {
  const sphere = (x: number, y: number, feet = 10) => ({ area: { shape: 'sphere', x, y, feet } });
  const MAP = { width: 40, height: 8, cellFeet: 5 };
  const areaLinesOf = (w: Awaited<ReturnType<typeof caster>>) =>
    w.lines().filter(({ kind }) => kind === 'combat_area');

  /** The map with a wall right of column 7 and the light of day, so the party sees the cells to its left. */
  const walled = (w: Awaited<ReturnType<typeof caster>>) => {
    let map: GridMap = { ...w.boards.board.map, fog: true, ambientLight: 'bright' };
    for (let y = 0; y < map.height; y += 1) {
      map = withEdge(map, { x: 7, y }, { x: 8, y }, { kind: 'wall' });
    }
    w.boards.board.map = map;
  };

  test('is a line of its cells before the rest, told to everybody when the party sees all of them', async () => {
    const w = await caster();
    w.roll(10, 5);
    ok(await w.cast([ARIA], { entry: 'Llamarada' }, sphere(10, 3)));
    const [first, ...rest] = w.lines();
    expect(first).toMatchObject({ kind: 'combat_area', visibility: 'all' });
    expect(bodyOf(first as never)).toEqual({
      who: { token_id: GOB1, name: 'Goblin' },
      damage_type_id: 'fire',
      shape: 'sphere',
      cells: areaCells({ shape: 'sphere', x: 10, y: 3, feet: 10 }, MAP),
    });
    expect(rest.some(({ kind }) => kind === 'combat_area')).toBe(false);
    expect(areaLinesOf(w)).toHaveLength(1);
  });

  test('is told to the group with only the cells it sees now, and whole to the game master, never the centre', async () => {
    const w = await caster();
    walled(w);
    w.roll(10, 5);
    ok(await w.cast([ARIA], { entry: 'Llamarada' }, sphere(8, 3, 15)));
    const [gm, all] = areaLinesOf(w);
    expect(gm).toMatchObject({ visibility: 'gm' });
    expect(all).toMatchObject({ visibility: 'all' });
    const whole = areaCells({ shape: 'sphere', x: 8, y: 3, feet: 15 }, MAP);
    const cells = (line: unknown) => bodyOf(line as never).cells as number[];
    expect(cells(gm)).toEqual(whole);
    const told = cells(all);
    expect(told.length).toBeGreaterThan(0);
    expect(told.length).toBeLessThan(whole.length);
    expect(told.every((cell) => cell % 60 < 8)).toBe(true);
    expect(told).toEqual(whole.filter((cell) => cell % 60 < 8));
    expect(bodyOf(gm as never).twin).toBe(bodyOf(all as never).twin);
    expect(JSON.stringify(bodyOf(all as never))).not.toContain(String(8 + 3 * 60 + 1000));
    expect(Object.keys(bodyOf(all as never)).sort()).toEqual([
      'cells',
      'damage_type_id',
      'shape',
      'twin',
      'who',
    ]);
  });

  test('is for the game master alone when the group sees none of its cells', async () => {
    const w = await caster();
    walled(w);
    w.roll(10, 5);
    ok(await w.cast([ARIA], { entry: 'Llamarada' }, sphere(20, 3)));
    const lines = areaLinesOf(w);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ visibility: 'gm' });
    expect(bodyOf(lines[0] as never)).not.toHaveProperty('twin');
  });

  test('carries no type when the effect does no damage, and the first type when it does several', async () => {
    const w = await caster();
    w.roll(10);
    ok(await w.cast([ARIA], custom({ conditionId: 'frightened' }), sphere(10, 3)));
    expect(bodyOf(areaLinesOf(w)[0] as never)).not.toHaveProperty('damage_type_id');
    const two = await caster();
    two.fighters.fighters.set(GOB1, {
      ...goblin,
      saves: [
        {
          ...llamarada,
          damage: [
            { dice: '2', damageTypeId: 'cold' },
            { dice: '3', damageTypeId: 'fire' },
          ],
        },
      ],
    });
    two.roll(10);
    ok(await two.cast([ARIA], { entry: 'Llamarada' }, sphere(10, 3)));
    expect(bodyOf(areaLinesOf(two)[0] as never)).toMatchObject({ damage_type_id: 'cold' });
  });

  test('is of a cone or a line that runs towards a cell, as the shape says', async () => {
    const w = await caster();
    w.roll(10, 5);
    const cone = { area: { shape: 'cone', x: 3, y: 1, feet: 15, aim: { x: 9, y: 1 } } };
    ok(await w.cast([ARIA], { entry: 'Llamarada' }, cone));
    expect(bodyOf(areaLinesOf(w)[0] as never)).toMatchObject({
      shape: 'cone',
      cells: areaCells({ shape: 'cone', x: 3, y: 1, feet: 15, aim: { x: 9, y: 1 } }, MAP),
    });
  });

  test('is only drawn: the targets are the ones that are named', async () => {
    const w = await caster();
    w.roll(10, 5);
    const reply = await w.cast([ARIA], { entry: 'Llamarada' }, sphere(3, 1, 30));
    expect(reply).toMatchObject({ saves: [{ tokenId: ARIA }] });
    expect(w.token(BRAN).hpCurrent).toBe(12);
    expect(w.token(GOB2).hpCurrent).toBe(30);
  });

  test('is none when the effect has none', async () => {
    const w = await caster();
    w.roll(10, 5);
    ok(await w.cast([ARIA]));
    expect(areaLinesOf(w)).toHaveLength(0);
  });

  test('is refused, and nothing is written, when it starts or aims outside the map', async () => {
    const w = await caster();
    w.roll(10, 5);
    expect(await w.cast([ARIA], { entry: 'Llamarada' }, sphere(40, 3))).toStrictEqual(
      refused('invalid_request'),
    );
    expect(await w.cast([ARIA], { entry: 'Llamarada' }, sphere(10, 8))).toStrictEqual(
      refused('invalid_request'),
    );
    const aimed = { area: { shape: 'line', x: 3, y: 1, feet: 15, aim: { x: 3, y: 8 } } };
    expect(await w.cast([ARIA], { entry: 'Llamarada' }, aimed)).toStrictEqual(
      refused('invalid_request'),
    );
    const edge = { area: { shape: 'line', x: 39, y: 7, feet: 15, aim: { x: 39, y: 6 } } };
    ok(await w.cast([ARIA], { entry: 'Llamarada' }, edge));
    expect(w.lines().filter(({ kind }) => kind === 'combat_area')).toHaveLength(1);
  });

  test('is not made by a player', async () => {
    const w = await caster();
    expect(await w.cast([ARIA], { entry: 'Llamarada' }, sphere(10, 3), 'u1')).toStrictEqual(
      refused('not_your_turn'),
    );
  });

  test('is told to the group as the disguise of its caster is', async () => {
    const w = await caster();
    w.token(GOB1).cover = { label: 'Mercader', side: 'neutral', portrait: null };
    w.roll(10, 5);
    ok(await w.cast([ARIA], { entry: 'Llamarada' }, sphere(10, 3)));
    const [gm, all] = areaLinesOf(w);
    expect(bodyOf(gm as never)).toMatchObject({ who: { name: 'Goblin' } });
    expect(bodyOf(all as never)).toMatchObject({ who: { name: 'Mercader' } });
  });
});

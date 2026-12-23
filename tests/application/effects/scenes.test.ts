import { describe, expect, test } from 'vitest';
import {
  type AreaScene,
  type AttackScene,
  type Scene,
  scenesOf,
  struckIn,
} from '../../../src/application/effects/scenes';
import type { Signature } from '../../../src/application/gamelog/combatEvents';
import {
  areaLine,
  aria,
  attack,
  effect,
  goblin,
  marker,
  ogre,
  orc,
  other,
  said,
  save,
} from './lines';

const only = (scenes: readonly Scene[]): AttackScene => scenes[0] as AttackScene;

describe('what a scene tells of an attack', () => {
  test('names who strikes whom, with what range, and how it went', () => {
    const scenes = scenesOf(
      [
        attack({
          rollId: 'abc',
          range: 'ranged',
          outcome: 'crit',
          damage: { rollId: 'd', spec: '1d6', total: 9, damageTypeId: 'piercing' },
        }),
      ],
      false,
    );
    expect(scenes).toEqual([
      {
        kind: 'attack',
        id: 'abc',
        truth: false,
        by: aria,
        target: goblin,
        range: 'ranged',
        damageTypeId: 'piercing',
        verdict: 'crit',
        amount: 9,
        seqs: [1],
      },
    ]);
  });

  test('an attack that does not say its range is a blow', () => {
    const line = attack();
    Reflect.deleteProperty(line.content, 'range');
    expect(only(scenesOf([line], false)).range).toBe('melee');
  });

  test.each([
    ['miss', 'miss'],
    ['failure', null],
  ] as const)('an outcome of %s is a verdict of %s', (outcome, verdict) => {
    expect(only(scenesOf([attack({ outcome })], false)).verdict).toBe(verdict);
  });

  test('a target that the line does not name, or does not show, is nobody', () => {
    const absent = attack();
    Reflect.deleteProperty(absent.content, 'target');
    expect(only(scenesOf([absent], false)).target).toBeNull();
    expect(only(scenesOf([attack({ target: null })], false)).target).toBeNull();
    expect(only(scenesOf([attack({ who: null })], false)).by).toBeNull();
  });
});

describe('what a blow took off', () => {
  const hit = { outcome: 'hit' } as const;

  test('is the damage that follows, aimed at the same creature by the same one', () => {
    expect(only(scenesOf([attack(hit), effect({ amount: 5 })], false)).amount).toBe(5);
  });

  test('is told by the lines of the same creature, though each names it with a signature of its own', () => {
    const lines = [attack(hit), effect({ who: { ...goblin }, by: { ...aria }, amount: 5 })];
    expect(only(scenesOf(lines, false)).amount).toBe(5);
  });

  test('is nothing when nothing says it', () => {
    expect(only(scenesOf([attack(hit)], false)).amount).toBeNull();
    expect(only(scenesOf([attack(hit), effect({ amount: undefined })], false)).amount).toBeNull();
  });

  test.each([['an unseen one strikes', { by: null }]])('stops where %s', (_, over) => {
    const roll = { damage: { rollId: 'd', spec: '1d6', total: 6, damageTypeId: 'slashing' } };
    const lines = [
      attack({ ...hit, ...roll }),
      effect({ amount: 1 }),
      effect({ ...over, amount: 9 }),
    ];
    expect(only(scenesOf(lines, false)).amount).toBe(1);
    expect(only(scenesOf([attack({ ...hit, ...roll }), effect(over)], false)).amount).toBe(6);
  });

  test('is only what damage took off: a creature that is healed by the same one adds nothing', () => {
    const lines = [attack(hit), effect({ what: 'heal', amount: 8 }), effect({ amount: 2 })];
    expect(only(scenesOf(lines, false)).amount).toBe(2);
  });

  test('is not told for a miss, nor when the line does not say how it went', () => {
    expect(
      only(scenesOf([attack({ outcome: 'miss' }), effect({ amount: 5 })], false)).amount,
    ).toBeNull();
    expect(
      only(scenesOf([attack({ outcome: undefined }), effect({ amount: 5 })], false)).amount,
    ).toBeNull();
  });

  test('the effects of a later attack are its own', () => {
    const scenes = scenesOf(
      [
        attack({ ...hit, rollId: 'one' }, { seq: 1 }),
        effect({ amount: 2 }, { seq: 2 }),
        attack({ ...hit, rollId: 'two' }, { seq: 3 }),
        effect({ amount: 6 }, { seq: 4 }),
      ],
      false,
    );
    expect(scenes.map((one) => (one as AttackScene).amount)).toEqual([2, 6]);
  });
});

describe('the lines a scene tells', () => {
  test('are the attack and the effects that follow it on the same creature by the same one', () => {
    const lines = [
      said({ seq: 1 }),
      attack({ rollId: 'one' }, { seq: 2 }),
      effect({ amount: 2 }, { seq: 3 }),
      effect({ what: 'stable' }, { seq: 4 }),
      said({ seq: 5 }),
      effect({ amount: 9 }, { seq: 6 }),
      attack({ rollId: 'two' }, { seq: 7 }),
    ];
    expect(scenesOf(lines, false).map(({ seqs }) => seqs)).toEqual([[2, 3, 4], [7]]);
  });

  test('are only the lines the viewer reads', () => {
    const lines = [
      attack({ twin: 't' }, { seq: 1, visibility: 'gm' }),
      effect({ twin: 't' }, { seq: 2, visibility: 'gm' }),
      attack({ twin: 't', who: null }, { seq: 3 }),
      effect({ twin: 't', by: null }, { seq: 4 }),
    ];
    expect(scenesOf(lines, true).map(({ seqs }) => seqs)).toEqual([[1, 2]]);
    expect(scenesOf(lines, false).map(({ seqs }) => seqs)).toEqual([[3, 4]]);
  });
});

describe('which lines the viewer may read', () => {
  const twin = 'twin-1';
  const party = (id: string) =>
    attack({ rollId: id, who: null, twin }, { seq: 2, visibility: 'all' });
  const master = (id: string) => attack({ rollId: id, twin }, { seq: 1, visibility: 'gm' });

  test('looking as the party, a line of the game master gives nothing, with its twin or alone', () => {
    expect(scenesOf([attack({}, { visibility: 'gm' })], false)).toEqual([]);
    expect(scenesOf([master('m'), party('p')], false).map(({ id }) => id)).toEqual(['p']);
  });

  test('looking as the master, a line of the party with no twin stays beside a line of the master with no twin', () => {
    const lines = [
      attack({ rollId: 'g' }, { seq: 1, visibility: 'gm' }),
      attack({ rollId: 'p' }, { seq: 2 }),
    ];
    expect(scenesOf(lines, true).map(({ id }) => id)).toEqual(['g', 'p']);
  });

  test('another twin does not stand for it', () => {
    const lines = [master('m'), attack({ rollId: 'q', twin: 'twin-2' }, { seq: 3 })];
    expect(scenesOf(lines, true).map(({ id }) => id)).toEqual(['m', 'q']);
  });
});

describe('a heal', () => {
  test('is a spark on the creature that is healed, with what it gained', () => {
    const lines = [effect({ what: 'heal', who: goblin, amount: 5, by: undefined }, { seq: 3 })];
    expect(scenesOf(lines, false)).toEqual([
      { kind: 'heal', id: 'heal:3', truth: false, who: goblin, amount: 5, seqs: [3] },
    ]);
  });

  test('that does not say how much has no number', () => {
    const [heal] = scenesOf([effect({ what: 'heal', amount: undefined })], false);
    expect(heal).toMatchObject({ kind: 'heal', amount: null });
  });
});

describe('a fall', () => {
  test.each(['down'] as const)('is told of a creature that is %s', (what) => {
    expect(scenesOf([effect({ what, by: undefined }, { seq: 4 })], false)).toEqual([
      { kind: 'fall', id: 'fall:4', truth: false, who: goblin, seqs: [4] },
    ]);
  });

  test('is not told of a creature that is only stable, or of one that is not seen', () => {
    expect(scenesOf([effect({ what: 'stable' })], false)).toEqual([]);
    expect(scenesOf([effect({ what: 'dead', who: null })], false)).toEqual([]);
  });

  test('that ends an attack is a scene of its own, and the chat holds its line for both', () => {
    const lines = [
      attack({}, { seq: 1 }),
      effect({}, { seq: 2 }),
      effect({ what: 'down' }, { seq: 3 }),
    ];
    expect(scenesOf(lines, false).map(({ id, seqs }) => [id, seqs])).toEqual([
      ['roll-1', [1, 2, 3]],
      ['fall:3', [3]],
    ]);
  });
});

describe('a saving throw', () => {
  test('that is passed is a shield on the creature that rolled it', () => {
    expect(scenesOf([save({}, { seq: 6 })], false)).toEqual([
      { kind: 'shield', id: 'shield:6', truth: false, who: goblin, seqs: [6] },
    ]);
  });
});

const burn = (who: Signature | null, seq: number, over: Parameters<typeof effect>[0] = {}) =>
  effect({ who, damageTypeId: 'fire', amount: 6, ...over }, { seq });

const area = (scenes: readonly Scene[], index = 0): AreaScene => scenes[index] as AreaScene;

describe('an area', () => {
  test('is damage of one type by one creature on two creatures or more', () => {
    const scenes = scenesOf([burn(goblin, 5), burn(orc, 6), burn(ogre, 7, { amount: 3 })], false);
    expect(scenes).toEqual([
      {
        kind: 'area',
        id: 'area:5',
        truth: false,
        by: aria,
        damageTypeId: 'fire',
        cells: null,
        hits: [
          { who: goblin, amount: 6 },
          { who: orc, amount: 6 },
          { who: ogre, amount: 3 },
        ],
        seqs: [5, 6, 7],
      },
    ]);
  });

  test('needs two creatures that are seen: a line that names nobody is not counted, and is held with the rest', () => {
    expect(scenesOf([burn(goblin, 1), burn(null, 2)], false)).toEqual([]);
    const scenes = scenesOf([burn(goblin, 1), burn(null, 2), burn(orc, 3)], false);
    expect(area(scenes).hits).toEqual([
      { who: goblin, amount: 6 },
      { who: orc, amount: 6 },
    ]);
    expect(area(scenes).seqs).toEqual([1, 2, 3]);
  });

  test('that does not say what it took has no number', () => {
    const scenes = scenesOf([burn(goblin, 1, { amount: undefined }), burn(orc, 2)], false);
    expect(area(scenes).hits[0]).toEqual({ who: goblin, amount: null });
  });

  test('goes on through the saving throws and the falls of those it reaches', () => {
    const lines = [
      save({ who: goblin, outcome: 'failure' }, { seq: 1 }),
      burn(goblin, 2),
      effect({ what: 'down', who: goblin }, { seq: 3 }),
      save({ who: orc, outcome: 'failure' }, { seq: 4 }),
      burn(orc, 5),
      save({ who: ogre, outcome: 'failure' }, { seq: 6 }),
    ];
    const scenes = scenesOf(lines, false);
    expect(scenes.map(({ id }) => id)).toEqual(['area:1', 'fall:3']);
    expect(area(scenes).seqs).toEqual([1, 2, 3, 4, 5]);
  });

  test('is cut by a creature that is hit again: that starts another blow', () => {
    const lines = [burn(goblin, 1), burn(orc, 2), burn(goblin, 3), burn(orc, 4)];
    const scenes = scenesOf(lines, false);
    expect(scenes.map(({ id, seqs }) => [id, seqs])).toEqual([
      ['area:1', [1, 2]],
      ['area:3', [3, 4]],
    ]);
  });

  test('is cut by another type of damage, and by another creature that deals it', () => {
    const types = [
      burn(goblin, 1),
      burn(orc, 2),
      burn(ogre, 3, { damageTypeId: 'cold' }),
      burn(goblin, 4, { damageTypeId: 'cold' }),
    ];
    expect(scenesOf(types, false).map(({ id }) => id)).toEqual(['area:1', 'area:3']);
    const makers = [
      burn(goblin, 1),
      burn(orc, 2),
      burn(ogre, 3, { by: orc }),
      burn(goblin, 4, { by: orc }),
    ];
    expect(scenesOf(makers, false).map(({ id }) => id)).toEqual(['area:1', 'area:3']);
  });

  test('is cut by any line that is not of the fight, or by an effect that does not follow damage', () => {
    const said3 = [burn(goblin, 1), said({ seq: 2 }), burn(orc, 3), burn(ogre, 4)];
    expect(scenesOf(said3, false).map(({ id }) => id)).toEqual(['area:3']);
    const heal = [effect({ what: 'heal', who: ogre }, { seq: 1 }), burn(goblin, 2), burn(orc, 3)];
    expect(scenesOf(heal, false).map(({ id }) => id)).toEqual(['heal:1', 'area:2']);
    const from = [effect({ what: 'down', who: ogre, by: orc }, { seq: 3 })];
    expect(scenesOf([burn(goblin, 1), burn(orc, 2), ...from], false).map(({ id }) => id)).toEqual([
      'area:1',
      'fall:3',
    ]);
  });

  test('is not made of the damage that follows an attack on the same creature, but of what comes after', () => {
    const lines = [attack({}, { seq: 1 }), burn(goblin, 2), burn(orc, 3), burn(ogre, 4)];
    const scenes = scenesOf(lines, false);
    expect(scenes.map(({ id, seqs }) => [id, seqs])).toEqual([
      ['roll-1', [1, 2]],
      ['area:3', [3, 4]],
    ]);
  });

  test('of a creature that is not told who deals it has nobody for its origin', () => {
    const lines = [burn(goblin, 1, { by: null }), burn(orc, 2, { by: null })];
    expect(area(scenesOf(lines, false)).by).toBeNull();
  });

  test('of nobody is cut by a line that is not of the fight as well', () => {
    const lines = [burn(goblin, 1, { by: null }), said({ seq: 2 }), burn(orc, 3, { by: null })];
    expect(scenesOf(lines, false)).toEqual([]);
  });

  test('takes a line with no creature that deals it for one that is not seen', () => {
    const lines = [burn(goblin, 1, { by: undefined }), burn(orc, 2, { by: null })];
    expect(scenesOf(lines, false)).toHaveLength(1);
    const apart = [burn(goblin, 1, { by: undefined }), burn(orc, 2)];
    expect(scenesOf(apart, false)).toEqual([]);
  });

  test('is made of what the viewer reads and of nothing else', () => {
    const lines = [
      burn(goblin, 1, { twin: 'a' }),
      burn(orc, 2, { twin: 'b' }),
      burn(ogre, 3, { twin: 'c' }),
    ].map((line, index) => ({ ...line, visibility: 'gm' as const, seq: index + 1 }));
    const told = [
      effect({ who: goblin, damageTypeId: 'fire', twin: 'a' }, { seq: 4 }),
      effect({ who: null, damageTypeId: 'fire', twin: 'b' }, { seq: 5 }),
      effect({ who: null, damageTypeId: 'fire', twin: 'c' }, { seq: 6 }),
    ];
    expect(scenesOf([...lines, ...told], false)).toEqual([]);
    const truth = scenesOf([...lines, ...told], true);
    expect(area(truth).hits.map(({ who }) => who)).toEqual([goblin, orc, ogre]);
    expect(area(truth).truth).toBe(true);
  });
});

describe('an area with its cells', () => {
  const cast = (seq = 1, over: Parameters<typeof areaLine>[0] = {}) => areaLine(over, { seq });

  test('is the line of its cells, with the creatures that the lines after it name', () => {
    const lines = [cast(1), burn(goblin, 2), burn(orc, 3, { amount: 3 })];
    expect(scenesOf(lines, false)).toEqual([
      {
        kind: 'area',
        id: 'area:1',
        truth: false,
        by: aria,
        damageTypeId: 'fire',
        cells: [66, 126],
        hits: [
          { who: goblin, amount: 6 },
          { who: orc, amount: 3 },
        ],
        seqs: [1, 2, 3],
      },
    ]);
  });

  test('goes on past the save of a creature that is not named, and counts each of those as a line of its own', () => {
    const unnamed = (seq: number) => save({ who: null, rollId: `u${seq}` }, { seq });
    const scene = area(scenesOf([cast(1), unnamed(2), unnamed(3), burn(goblin, 4)], false));
    expect(scene.seqs).toEqual([1, 2, 3, 4]);
    expect(scene.hits).toEqual([{ who: goblin, amount: 6 }]);
  });

  test('is one blow when a creature takes damage of two types, which is added', () => {
    const lines = [
      cast(1),
      burn(goblin, 2),
      burn(goblin, 3, { damageTypeId: 'cold', amount: 4 }),
      burn(orc, 4),
    ];
    const scenes = scenesOf(lines, false);
    expect(scenes).toHaveLength(1);
    expect(area(scenes).hits).toEqual([
      { who: goblin, amount: 10 },
      { who: orc, amount: 6 },
    ]);
    expect(area(scenes).seqs).toEqual([1, 2, 3, 4]);
  });

  test('does not know what a creature lost when one of its lines does not say', () => {
    const lines = [
      cast(1),
      burn(goblin, 2, { amount: undefined }),
      burn(goblin, 3, { damageTypeId: 'cold', amount: 4 }),
      burn(orc, 4, { amount: 2 }),
      burn(orc, 5, { damageTypeId: 'cold', amount: undefined }),
    ];
    expect(area(scenesOf(lines, false)).hits).toEqual([
      { who: goblin, amount: null },
      { who: orc, amount: null },
    ]);
  });

  test('goes on through the saving throws and the falls, and holds those that come last', () => {
    const lines = [
      cast(1),
      save({ who: goblin, outcome: 'failure' }, { seq: 2 }),
      burn(goblin, 3),
      effect({ what: 'down', who: goblin }, { seq: 4 }),
      save({ who: orc }, { seq: 5 }),
      save({ who: null }, { seq: 6 }),
    ];
    const scenes = scenesOf(lines, false);
    expect(scenes.map(({ id }) => id)).toEqual(['area:1', 'fall:4', 'shield:5']);
    expect(area(scenes).seqs).toEqual([1, 2, 3, 4, 5, 6]);
  });

  test('of a creature that is not seen ends at a message, a roll of another kind or a marker', () => {
    const unseen = cast(1, { who: null });
    const unnamedBurn = burn(goblin, 2, { by: undefined });
    for (const after of [said({ seq: 3 }), other('check', { seq: 3 }), marker({ seq: 3 })]) {
      expect(area(scenesOf([unseen, unnamedBurn, after], false)).seqs).toEqual([1, 2]);
    }
  });

  test('goes on through the lines of several conditions on one creature, each a line of its own', () => {
    const condition = (conditionId: string, seq: number) =>
      effect({ what: 'condition_on', who: goblin, conditionId }, { seq });
    const lines = [cast(1), burn(goblin, 2), condition('prone', 3), condition('poisoned', 4)];
    expect(area(scenesOf(lines, false)).seqs).toEqual([1, 2, 3, 4]);
  });

  test('takes its type of damage from damage, not from a line of another kind', () => {
    const lines = [
      cast(1, { damageTypeId: undefined }),
      effect(
        { what: 'condition_on', who: ogre, conditionId: 'prone', damageTypeId: 'cold' },
        { seq: 2 },
      ),
      burn(goblin, 3),
    ];
    expect(area(scenesOf(lines, false)).damageTypeId).toBe('fire');
  });

  test('ends at the next area, and at the same type of damage on a creature or the same saving throw again', () => {
    const next = scenesOf([cast(1), burn(goblin, 2), cast(3), burn(orc, 4)], false);
    expect(next.map(({ id, seqs }) => [id, seqs])).toEqual([
      ['area:1', [1, 2]],
      ['area:3', [3, 4]],
    ]);
    const again = scenesOf([cast(1), burn(goblin, 2), burn(goblin, 3), burn(orc, 4)], false);
    expect(again.map(({ id, seqs }) => [id, seqs])).toEqual([
      ['area:1', [1, 2]],
      ['area:3', [3, 4]],
    ]);
    const saved = scenesOf(
      [cast(1), save({ who: goblin }, { seq: 2 }), save({ who: goblin }, { seq: 3 })],
      false,
    );
    expect(saved.filter(({ kind }) => kind === 'area').map(({ seqs }) => seqs)).toEqual([[1, 2]]);
  });

  test('is of no creature that is not told, though lines of nobody follow one another', () => {
    const lines = [
      cast(1),
      burn(null, 2),
      burn(null, 3),
      save({ who: null }, { seq: 4 }),
      save({ who: null }, { seq: 5 }),
    ];
    expect(area(scenesOf(lines, false)).seqs).toEqual([1, 2, 3, 4, 5]);
  });

  test('of a creature that is not seen takes the damage that does not say whose it is', () => {
    const lines = [cast(1, { who: null }), burn(goblin, 2, { by: undefined })];
    expect(area(scenesOf(lines, false)).seqs).toEqual([1, 2]);
  });

  test('has no cells when the line has none: the creatures that are told make the area', () => {
    const lines = [cast(1, { cells: [] }), burn(goblin, 2), burn(orc, 3)];
    expect(area(scenesOf(lines, false)).cells).toBeNull();
  });

  test('is not made again from the damage that its own lines tell', () => {
    const lines = [cast(1), burn(goblin, 2), burn(orc, 3)];
    expect(scenesOf(lines, false)).toHaveLength(1);
  });

  test('tells the group what it was told and the master what the master was, never the other way', () => {
    const truth = [
      { ...cast(1, { cells: [66, 126, 186], twin: 'x' }), visibility: 'gm' as const },
      { ...burn(goblin, 2, { twin: 'a' }), visibility: 'gm' as const },
    ];
    const told = [cast(3, { cells: [66], twin: 'x' }), burn(goblin, 4, { twin: 'a' })];
    const group = scenesOf([...truth, ...told], false);
    expect(area(group).cells).toEqual([66]);
    expect(area(group).truth).toBe(false);
    const master = scenesOf([...truth, ...told], true);
    expect(master).toHaveLength(1);
    expect(area(master).cells).toEqual([66, 126, 186]);
    expect(area(master).truth).toBe(true);
  });
});

describe('who a scene takes hit points from', () => {
  test('is the target of an attack that hit, or crit, and nobody when it missed, or there is no target or no verdict', () => {
    const scene = (over: Partial<AttackScene>) => ({
      ...only(scenesOf([attack()], false)),
      ...over,
    });
    expect(struckIn(scene({ verdict: 'hit' }))).toEqual(['goblin']);
    expect(struckIn(scene({ verdict: 'crit' }))).toEqual(['goblin']);
    expect(struckIn(scene({ verdict: 'miss' }))).toEqual([]);
    expect(struckIn(scene({ verdict: null }))).toEqual([]);
    expect(struckIn(scene({ target: null }))).toEqual([]);
  });

  test('is each creature of an area that is told, and nobody for a heal, a shield or a fall', () => {
    const scenes = scenesOf([areaLine({}, { seq: 1 }), burn(goblin, 2), burn(orc, 3)], false);
    expect(struckIn(area(scenes))).toEqual(['goblin', 'orc']);
    const others = scenesOf(
      [
        effect({ what: 'heal' }, { seq: 1 }),
        save({}, { seq: 2 }),
        effect({ what: 'down' }, { seq: 3 }),
      ],
      false,
    );
    expect(others.map(({ kind }) => kind)).toEqual(['heal', 'shield', 'fall']);
    expect(others.flatMap(struckIn)).toEqual([]);
  });
});

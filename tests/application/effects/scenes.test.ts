import { describe, expect, test } from 'vitest';
import { type Scene, scenesOf } from '../../../src/application/effects/scenes';
import { aria, attack, effect, goblin, marker, orc, other, said } from './lines';

const only = (scenes: readonly Scene[]): Scene => scenes[0] as Scene;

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

  test('the truth is what the viewer looks from', () => {
    expect(only(scenesOf([attack()], true)).truth).toBe(true);
  });

  test.each([
    ['hit', 'hit'],
    ['crit', 'crit'],
    ['miss', 'miss'],
    ['success', null],
    ['failure', null],
    [undefined, null],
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

  test('a miss tells no type of damage', () => {
    expect(only(scenesOf([attack({ outcome: 'miss' })], false)).damageTypeId).toBeUndefined();
  });

  test('only attacks make scenes', () => {
    expect(
      scenesOf(
        [other('initiative'), other('save'), other('check'), said(), marker(), effect()],
        false,
      ),
    ).toEqual([]);
  });

  test('every attack is a scene, in order', () => {
    const scenes = scenesOf(
      [
        attack({ rollId: 'one' }, { seq: 1 }),
        said({ seq: 2 }),
        attack({ rollId: 'two' }, { seq: 3 }),
      ],
      false,
    );
    expect(scenes.map(({ id }) => id)).toEqual(['one', 'two']);
  });
});

describe('what a blow took off', () => {
  const hit = { outcome: 'hit' } as const;

  test('is the damage that follows, aimed at the same creature by the same one', () => {
    expect(only(scenesOf([attack(hit), effect({ amount: 5 })], false)).amount).toBe(5);
  });

  test('adds up the lines of damage of the scene', () => {
    expect(
      only(scenesOf([attack(hit), effect({ amount: 5 }), effect({ amount: 2 })], false)).amount,
    ).toBe(7);
  });

  test('goes on through the lines of the scene that are not damage', () => {
    expect(
      only(
        scenesOf(
          [attack(hit), effect({ what: 'down', amount: undefined }), effect({ amount: 3 })],
          false,
        ),
      ).amount,
    ).toBe(3);
  });

  test('is the damage of the roll when no line of damage follows', () => {
    const roll = { damage: { rollId: 'd', spec: '1d6', total: 6, damageTypeId: 'slashing' } };
    expect(only(scenesOf([attack({ ...hit, ...roll })], false)).amount).toBe(6);
  });

  test('prefers what the lines took off to the roll', () => {
    const roll = { damage: { rollId: 'd', spec: '1d6', total: 6, damageTypeId: 'slashing' } };
    expect(only(scenesOf([attack({ ...hit, ...roll }), effect({ amount: 2 })], false)).amount).toBe(
      2,
    );
  });

  test('is told by a line of damage that has an amount of zero', () => {
    const roll = { damage: { rollId: 'd', spec: '1d6', total: 6, damageTypeId: 'slashing' } };
    expect(only(scenesOf([attack({ ...hit, ...roll }), effect({ amount: 0 })], false)).amount).toBe(
      0,
    );
  });

  test('is told by the lines of the same creature, though each names it with a signature of its own', () => {
    const lines = [attack(hit), effect({ who: { ...goblin }, by: { ...aria }, amount: 5 })];
    expect(only(scenesOf(lines, false)).amount).toBe(5);
  });

  test('is nothing when nothing says it', () => {
    expect(only(scenesOf([attack(hit)], false)).amount).toBeNull();
    expect(only(scenesOf([attack(hit), effect({ amount: undefined })], false)).amount).toBeNull();
  });

  test.each([
    ['another creature is hurt', { who: orc }],
    ['another one strikes', { by: orc }],
    ['an unseen one strikes', { by: null }],
    ['nobody strikes', { by: undefined }],
  ])('stops where %s', (_, over) => {
    const roll = { damage: { rollId: 'd', spec: '1d6', total: 6, damageTypeId: 'slashing' } };
    const lines = [
      attack({ ...hit, ...roll }),
      effect({ amount: 1 }),
      effect({ ...over, amount: 9 }),
    ];
    expect(only(scenesOf(lines, false)).amount).toBe(1);
    expect(only(scenesOf([attack({ ...hit, ...roll }), effect(over)], false)).amount).toBe(6);
  });

  test('is told by the line when no effect line says how much, and a damage with no number adds none', () => {
    const roll = { damage: { rollId: 'd', spec: '1d6', total: 3, damageTypeId: 'piercing' } };
    expect(
      only(scenesOf([attack({ ...hit, ...roll }), effect({ amount: undefined })], false)).amount,
    ).toBe(3);
    expect(only(scenesOf([attack({ ...hit, ...roll }), effect({ amount: 0 })], false)).amount).toBe(
      0,
    );
  });

  test('is only what damage took off: a creature that is healed by the same one adds nothing', () => {
    const lines = [attack(hit), effect({ what: 'heal', amount: 8 }), effect({ amount: 2 })];
    expect(only(scenesOf(lines, false)).amount).toBe(2);
  });

  test('stops at a line that is not an effect', () => {
    expect(only(scenesOf([attack(hit), said(), effect({ amount: 5 })], false)).amount).toBeNull();
  });

  test('matches the creatures that are not seen with each other', () => {
    const unseen = { who: null, target: null } as const;
    expect(
      only(
        scenesOf(
          [attack({ ...hit, ...unseen }), effect({ who: null, by: null, amount: 4 })],
          false,
        ),
      ).amount,
    ).toBe(4);
  });

  test('is not told for a miss, nor when the line does not say how it went', () => {
    expect(
      only(scenesOf([attack({ outcome: 'miss' }), effect({ amount: 5 })], false)).amount,
    ).toBeNull();
    expect(
      only(scenesOf([attack({ outcome: undefined }), effect({ amount: 5 })], false)).amount,
    ).toBeNull();
  });

  test('is told for a critical hit', () => {
    expect(only(scenesOf([attack({ outcome: 'crit' }), effect({ amount: 8 })], false)).amount).toBe(
      8,
    );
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
    expect(scenes.map(({ amount }) => amount)).toEqual([2, 6]);
  });
});

describe('the lines a scene tells', () => {
  test('are the attack and the effects that follow it on the same creature by the same one', () => {
    const lines = [
      said({ seq: 1 }),
      attack({ rollId: 'one' }, { seq: 2 }),
      effect({ amount: 2 }, { seq: 3 }),
      effect({ what: 'heal', amount: 1 }, { seq: 4 }),
      said({ seq: 5 }),
      effect({ amount: 9 }, { seq: 6 }),
      attack({ rollId: 'two' }, { seq: 7 }),
    ];
    expect(scenesOf(lines, false).map(({ seqs }) => seqs)).toEqual([[2, 3, 4], [7]]);
  });

  test('leave out the effects on another creature or by another one', () => {
    const lines = [
      attack({}, { seq: 1 }),
      effect({ who: orc }, { seq: 2 }),
      effect({}, { seq: 3 }),
    ];
    expect(only(scenesOf(lines, false)).seqs).toEqual([1]);
    const by = [attack({}, { seq: 1 }), effect({ by: orc }, { seq: 2 })];
    expect(only(scenesOf(by, false)).seqs).toEqual([1]);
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

  test('looking as the master, the line of the master stands for its twin', () => {
    const scenes = scenesOf([master('m'), party('p')], true);
    expect(scenes.map(({ id }) => id)).toEqual(['m']);
    expect(only(scenes).by).toEqual(aria);
  });

  test('looking as the master, a line with no twin is read, and so is a line whose twin is not there', () => {
    expect(scenesOf([attack({ rollId: 'a' }, { seq: 1 })], true).map(({ id }) => id)).toEqual([
      'a',
    ]);
    expect(scenesOf([party('p')], true).map(({ id }) => id)).toEqual(['p']);
  });

  test('looking as the master, a line of the party with no twin stays beside a line of the master with no twin', () => {
    const lines = [
      attack({ rollId: 'g' }, { seq: 1, visibility: 'gm' }),
      attack({ rollId: 'p' }, { seq: 2 }),
    ];
    expect(scenesOf(lines, true).map(({ id }) => id)).toEqual(['g', 'p']);
  });

  test('a line for the master alone is read looking as the master', () => {
    expect(scenesOf([attack({ rollId: 'g' }, { visibility: 'gm' })], true)).toHaveLength(1);
  });

  test('another twin does not stand for it', () => {
    const lines = [master('m'), attack({ rollId: 'q', twin: 'twin-2' }, { seq: 3 })];
    expect(scenesOf(lines, true).map(({ id }) => id)).toEqual(['m', 'q']);
  });

  test('the effects of the master do not follow an attack of the party, and the other way round', () => {
    const lines = [
      master('m'),
      effect({ amount: 9, twin }, { seq: 1, visibility: 'gm' }),
      party('p'),
      effect({ amount: 3, twin }, { seq: 2 }),
    ];
    expect(scenesOf(lines, true).map(({ id }) => id)).toEqual(['m']);
    expect(scenesOf(lines, false).map(({ id }) => id)).toEqual(['p']);
  });
});

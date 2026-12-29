import { describe, expect, test } from 'vitest';
import { cellCode } from '../../../src/domain/board/areaCells';
import type { DirectSpell } from '../../../src/domain/character/DirectSpell';
import type { SpellEffect } from '../../../src/domain/rules/RuleProfile';
import type { ActReply } from '../../../src/server/combat/actHandler';
import { companionSeat } from '../../../src/server/combat/aiCombat';
import type { Fighter, SheetChange } from '../../../src/server/combat/ports';
import { withWall } from '../../domain/board/moveFixtures';
import { bodyOf, fight, goblin, ok, refused, rollLinesOf } from './fight';
import { ANA, ARIA, BEN, BRAN, CAMPAIGN, GM, GOB1, GOB2, LIA, ORC, SHADE } from './world';

const NUMBERS = { attackBonus: 6, saveDc: 14, modifier: 3 };

const spell = (id: string, effect: SpellEffect, over: Partial<DirectSpell> = {}): DirectSpell => ({
  id,
  name: id,
  economy: 'action',
  effect,
  dice: `${effect.dice.count}d${effect.dice.die}`,
  targets: effect.targets?.count ?? 1,
  ...NUMBERS,
  ...over,
});
const slotted = (name: string, level: number) => ({
  line: { of: 'spell', what: name, amount: level } as const,
  slot: { key: `${level}`, was: 1 },
});
const burst = (
  shape: 'sphere' | 'cone' | 'line' | 'cube',
  feet: number,
  rangeFeet: number,
): SpellEffect => ({
  kind: 'save',
  rangeFeet,
  abilityId: 'dex',
  dice: { count: 8, die: 6 },
  damageTypeId: 'fire',
  halfOnSuccess: true,
  area: { shape, feet },
});

const touch = (over: object): SpellEffect => ({
  kind: 'attack',
  melee: true,
  rangeFeet: 5,
  dice: { count: 3, die: 6 },
  damageTypeId: 'necrotic',
  ...over,
});

const SPELLS = [
  spell('fire-bolt', {
    kind: 'attack',
    rangeFeet: 30,
    dice: { count: 2, die: 10 },
    damageTypeId: 'fire',
  }),
  spell('shocking-grasp', {
    kind: 'attack',
    melee: true,
    rangeFeet: 5,
    dice: { count: 1, die: 8 },
    damageTypeId: 'lightning',
  }),
  spell(
    'scorching-ray',
    {
      kind: 'attack',
      rangeFeet: 120,
      dice: { count: 2, die: 6 },
      damageTypeId: 'fire',
      targets: { count: 3 },
    },
    slotted('scorching-ray', 2),
  ),
  spell(
    'magic-missile',
    {
      kind: 'sure',
      rangeFeet: 120,
      dice: { count: 1, die: 4, plus: 1 },
      damageTypeId: 'force',
      targets: { count: 3 },
    },
    slotted('magic-missile', 1),
  ),
  spell('sacred-flame', {
    kind: 'save',
    rangeFeet: 30,
    abilityId: 'dex',
    dice: { count: 1, die: 8 },
    damageTypeId: 'radiant',
    halfOnSuccess: false,
  }),
  spell(
    'chain-lightning',
    {
      kind: 'save',
      rangeFeet: 150,
      abilityId: 'dex',
      dice: { count: 10, die: 8 },
      damageTypeId: 'lightning',
      halfOnSuccess: true,
      targets: { count: 4 },
      leapFeet: 10,
    },
    slotted('chain-lightning', 6),
  ),
  spell(
    'ice-storm',
    {
      ...burst('sphere', 5, 30),
      also: { dice: { count: 4, die: 6 }, damageTypeId: 'cold' },
    } as SpellEffect,
    { ...slotted('ice-storm', 4), also: '4d6' },
  ),
  spell(
    'moonbeam',
    {
      ...burst('sphere', 5, 30),
      halfOnSuccess: false,
      conditionId: 'restrained',
      lasts: 'end',
    } as SpellEffect,
    { ...slotted('moonbeam', 2), concentrates: { spellId: 'moonbeam', level: 2 } },
  ),
  ...[false, true].map((repeats) =>
    spell(
      repeats ? 'sphere-again' : 'sphere',
      { ...burst('cube', 5, 60), nearFeet: 5, lasts: 'end', again: 'bonus' } as SpellEffect,
      { ...slotted('sphere', 2), concentrates: { spellId: 'sphere', level: 2 }, repeats },
    ),
  ),
  spell(
    'spirits',
    {
      kind: 'aura',
      rangeFeet: 0,
      aroundFeet: 15,
      abilityId: 'wis',
      dice: { count: 3, die: 8 },
      damageTypeId: 'radiant',
      halfOnSuccess: true,
      lasts: 'end',
    },
    { ...slotted('spirits', 3), concentrates: { spellId: 'spirits', level: 3 } },
  ),
  spell(
    'mind-spike',
    {
      kind: 'save',
      rangeFeet: 120,
      abilityId: 'wis',
      dice: { count: 3, die: 8 },
      damageTypeId: 'psychic',
      halfOnSuccess: true,
    },
    { concentrates: { spellId: 'mind-spike', level: 2 } },
  ),
  spell(
    'smite',
    {
      kind: 'smite',
      rangeFeet: 0,
      dice: { count: 2, die: 8 },
      damageTypeId: 'radiant',
      against: { creatureTypeIds: ['fiend', 'undead'], count: 1 },
    },
    { ...slotted('smite', 1), economy: 'bonus' },
  ),
  spell(
    'plain-smite',
    {
      kind: 'smite',
      rangeFeet: 0,
      dice: { count: 2, die: 6 },
      damageTypeId: 'radiant',
    },
    { economy: 'bonus' },
  ),
  spell(
    'wild-bolt',
    { kind: 'attack', rangeFeet: 30, dice: { count: 1, die: 10 }, damageTypeId: 'fire' },
    { ofSorcerer: true },
  ),
  spell('wild-burst', burst('sphere', 5, 30), { ofSorcerer: true }),
  spell('quick', touch({}), {
    ...slotted('quick', 1),
    economy: 'bonus',
    sorceryPoints: { name: 'Conjuro acelerado', cost: 2, was: 1 },
  }),
  spell('free-bite', touch({}), {
    line: { of: 'free-spell', what: 'free-bite', amount: 1 },
    slot: { key: 'free-free-bite', was: 0 },
  }),
  spell('heavy-burst', burst('sphere', 5, 30), { heightened: true }),
  spell('heavy-beam', { ...burst('sphere', 5, 30), lasts: 'end' } as SpellEffect, {
    heightened: true,
    concentrates: { spellId: 'heavy-beam', level: 2 },
  }),
  spell(
    'heavy-touch',
    {
      kind: 'save',
      rangeFeet: 30,
      abilityId: 'dex',
      dice: { count: 1, die: 8 },
      damageTypeId: 'radiant',
      halfOnSuccess: false,
    },
    { heightened: true },
  ),
  spell(
    'orb',
    {
      kind: 'attack',
      rangeFeet: 30,
      dice: { count: 3, die: 8 },
      damageTypeId: 'fire',
      orTypeIds: ['cold'],
      leapFeet: 10,
    },
    { leaps: 1 },
  ),
  spell(
    'wild-die',
    { kind: 'attack', rangeFeet: 30, dice: { count: 1, die: 8 }, damageTypeId: 'fire' },
    { explodes: 3 },
  ),
  spell(
    'wild-ten',
    { kind: 'attack', rangeFeet: 30, dice: { count: 1, die: 10 }, damageTypeId: 'fire' },
    { explodes: 3 },
  ),
  spell(
    'ice-knife',
    {
      kind: 'attack',
      rangeFeet: 60,
      dice: { count: 1, die: 10 },
      damageTypeId: 'piercing',
      also: {
        dice: { count: 2, die: 6 },
        damageTypeId: 'cold',
        abilityId: 'dex',
        aroundFeet: 5,
      },
    },
    { also: '2d6' },
  ),
  spell(
    'hex',
    {
      kind: 'curse',
      rangeFeet: 30,
      dice: { count: 1, die: 6 },
      damageTypeId: 'necrotic',
      again: 'bonus',
    },
    { ...slotted('hex', 1), economy: 'bonus', concentrates: { spellId: 'hex', level: 1 } },
  ),
  spell(
    'rebuke',
    {
      kind: 'save',
      rangeFeet: 60,
      abilityId: 'dex',
      dice: { count: 2, die: 10 },
      damageTypeId: 'fire',
      halfOnSuccess: true,
    },
    { ...slotted('rebuke', 1), economy: 'reaction' },
  ),
  spell(
    'acid',
    {
      kind: 'attack',
      rangeFeet: 90,
      dice: { count: 4, die: 4 },
      damageTypeId: 'acid',
      halfOnMiss: true,
      later: { dice: { count: 2, die: 4 }, when: 'end' },
    },
    { halfOnMiss: true, later: '3d4' },
  ),
  spell(
    'vitriol',
    {
      ...burst('sphere', 5, 30),
      later: { dice: { count: 5, die: 4 }, when: 'end' },
    } as SpellEffect,
    { later: '5d4' },
  ),
  spell(
    'searing',
    {
      kind: 'smite',
      rangeFeet: 0,
      dice: { count: 1, die: 6 },
      damageTypeId: 'fire',
      later: { dice: { count: 1, die: 6 }, when: 'start', until: 'con' },
    },
    { economy: 'bonus', later: '1d6' },
  ),
  spell(
    'heal',
    {
      kind: 'heal',
      rangeFeet: 60,
      dice: { count: 70, die: 1 },
      fixed: true,
      cures: ['blinded', 'poisoned'],
    },
    { dice: '9' },
  ),
  spell(
    'snare',
    {
      kind: 'snare',
      rangeFeet: 0,
      abilityId: 'str',
      dice: { count: 1, die: 6 },
      damageTypeId: 'piercing',
      conditionId: 'restrained',
    },
    { ...slotted('snare', 1), economy: 'bonus', concentrates: { spellId: 'snare', level: 1 } },
  ),
  spell('drain', touch({ drains: true })),
  spell('blade', touch({ readies: true, again: 'action' }), {
    ...slotted('blade', 2),
    economy: 'bonus',
  }),
  spell('blade-lit', touch({ readies: true, again: 'action' }), { repeats: true }),
  spell('fireball', burst('sphere', 5, 30), slotted('fireball', 3)),
  spell('burning-hands', burst('cone', 15, 0), slotted('burning-hands', 1)),
  spell('lightning-bolt', burst('line', 30, 0), slotted('lightning-bolt', 3)),
  spell('thunderwave', burst('cube', 15, 0), slotted('thunderwave', 1)),
  spell(
    'healing-word',
    { kind: 'heal', rangeFeet: 30, dice: { count: 2, die: 4 } },
    { economy: 'bonus', ...slotted('healing-word', 1) },
  ),
  spell(
    'mass-healing-word',
    { kind: 'heal', rangeFeet: 30, dice: { count: 2, die: 4 }, targets: { count: 3 } },
    { economy: 'bonus', ...slotted('mass-healing-word', 3) },
  ),
];

/** The fight with Aria casting: `cast` asks for a spell at creatures, or at a cell. */
async function casting() {
  const w = await fight();
  for (const one of SPELLS) w.spells.known.set(one.id, one);
  const cast = (
    spellId: string,
    at: string[] | { x: number; y: number },
    over: object = {},
    user = ANA,
  ) =>
    w.act(user, {
      kind: 'cast',
      spellId,
      ...(Array.isArray(at) ? { targetIds: at } : { point: at }),
      ...over,
    });
  const specs = () => w.requests().map(({ spec }) => spec);
  const hp = (id: string) => w.token(id).hpCurrent;
  const wall = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    w.boards.board.map = withWall(w.boards.board.map, a, b);
  };
  return { ...w, cast, specs, hp, wall };
}

const amounts = (events: { body: unknown }[], what: string) =>
  events
    .map(bodyOf)
    .filter((body) => body.what === what)
    .map(({ amount }) => amount);

describe('a spell that attacks', () => {
  test('rolls to hit with the bonus of its caster, then its dice, and takes the action', async () => {
    const w = await casting();
    w.roll(12, 11);
    const reply = await w.cast('fire-bolt', [GOB2]);
    expect(reply).toMatchObject({
      ok: true,
      cast: { spellId: 'fire-bolt', attacks: [{ targetId: GOB2, outcome: 'hit', damage: 11 }] },
    });
    expect(reply).not.toHaveProperty('cast.level');
    // With a goblin beside her, a ranged spell is clumsy.
    expect(w.specs()).toStrictEqual(['2d20kl1+6', '2d10']);
    expect(w.hp(GOB2)).toBe(19);
    expect(w.row(ARIA)).toMatchObject({ actionUsed: true, attacksMade: 0, marks: [] });
    expect(bodyOf(rollLinesOf(w.lines())[0] as never)).toMatchObject({ label: 'fire-bolt' });
    expect(w.combats.slots).toStrictEqual([]);
    expect(await w.cast('fire-bolt', [GOB2])).toStrictEqual(refused('nothing_left'));
  });

  test('doubles its dice on a critical hit, and is not clumsy when it is a touch', async () => {
    const w = await casting();
    w.roll(20, 9);
    ok(await w.cast('shocking-grasp', [GOB1]));
    expect(w.specs()).toStrictEqual(['1d20+6', '2d8']);
    expect(await (await casting()).cast('shocking-grasp', [GOB2])).toStrictEqual(
      refused('out_of_range'),
    );
  });

  test('throws one ray after another at those named, in turns when they are fewer', async () => {
    const w = await casting();
    w.roll(12, 5, 12, 6, 12, 7);
    const reply = await w.cast('scorching-ray', [GOB1, GOB2]);
    expect(reply).toMatchObject({
      cast: { level: 2, attacks: [{ targetId: GOB1 }, { targetId: GOB2 }, { targetId: GOB1 }] },
    });
    expect([w.hp(GOB1), w.hp(GOB2)]).toStrictEqual([18, 24]);
  });

  test('loses the rays left for a creature that has fallen', async () => {
    const w = await casting();
    w.token(GOB1).hpCurrent = 4;
    w.roll(12, 5, 12, 6);
    const reply = await w.cast('scorching-ray', [GOB1, GOB1, GOB2]);
    expect(reply).toMatchObject({
      cast: { attacks: [{ targetId: GOB1, fell: 'down' }, { targetId: GOB2 }] },
    });
    expect([w.hp(GOB1), w.hp(GOB2)]).toStrictEqual([0, 24]);
  });

  test('stops, with nothing spent, when the dice cannot be rolled', async () => {
    const w = await casting();
    w.roll(12, 5);
    w.dice.failOnRequest(w.dice.requests.length + 3, 'rate_limited');
    expect(await w.cast('scorching-ray', [GOB1])).toStrictEqual(refused('rate_limited'));
    expect(w.hp(GOB1)).toBe(30);
    expect(w.combats.slots).toStrictEqual([]);
    expect(w.row(ARIA).actionUsed).toBe(false);
  });
});

describe('a spell that never misses', () => {
  test('hits each creature with all of its darts at once, and nobody rolls to avoid it', async () => {
    const w = await casting();
    w.roll(7, 3);
    const reply = await w.cast('magic-missile', [GOB1, GOB2]);
    expect(w.specs()).toStrictEqual(['2d4+2', '1d4+1']);
    expect(reply).toMatchObject({
      cast: {
        level: 1,
        saves: [
          { tokenId: GOB1, total: null, damage: 9 },
          { tokenId: GOB2, total: null, damage: 4 },
        ],
      },
    });
    expect([w.hp(GOB1), w.hp(GOB2)]).toStrictEqual([21, 26]);
  });

  test('puts all of them on the only one named, and no more than it has', async () => {
    const w = await casting();
    expect(await w.cast('magic-missile', [GOB1, GOB1, GOB1, GOB1])).toStrictEqual(
      refused('invalid_request'),
    );
    w.roll(7);
    ok(await w.cast('magic-missile', [GOB1]));
    expect(w.specs()).toStrictEqual(['3d4+3']);
  });

  test('stops when its dice cannot be rolled', async () => {
    const w = await casting();
    w.dice.failNext('unavailable');
    expect(await w.cast('magic-missile', [GOB1])).toStrictEqual(refused('unavailable'));
  });
});

describe('a spell that asks for a save', () => {
  test('is rolled by its target against the difficulty of its caster', async () => {
    const w = await casting();
    w.roll(5, 13);
    expect(await w.cast('sacred-flame', [GOB1])).toMatchObject({
      cast: { saves: [{ tokenId: GOB1, outcome: 'failure', total: 13, damage: 5 }] },
    });
    expect(bodyOf(rollLinesOf(w.lines())[0] as never)).toMatchObject({
      label: 'sacred-flame',
    });
    const saved = await casting();
    saved.roll(5, 14);
    ok(await saved.cast('sacred-flame', [GOB1]));
    expect(saved.hp(GOB1)).toBe(30);
  });

  test('is easier for a creature that dodges', async () => {
    const w = await casting();
    w.row(GOB1).dodging = true;
    w.roll(5, 13);
    ok(await w.cast('sacred-flame', [GOB1]));
    expect(w.specs()[1]).toBe('2d20kh1+0');
    const other = await casting();
    other.row(GOB2).dodging = true;
    other.roll(5, 13);
    ok(await other.cast('sacred-flame', [GOB1]));
    expect(other.specs()[1]).toBe('1d20+0');
  });
});

describe('a spell that leaps from one to others', () => {
  test('is rolled once and saved by each, named once or more', async () => {
    const w = await casting();
    w.roll(9, 1, 1);
    expect(await w.cast('chain-lightning', [GOB1, GOB2, GOB1])).toMatchObject({
      cast: { saves: [{ tokenId: GOB1 }, { tokenId: GOB2 }] },
    });
    expect([w.hp(GOB1), w.hp(GOB2)]).toStrictEqual([21, 21]);
  });

  test('leaps no further than it says from the first', async () => {
    const w = await casting();
    Object.assign(w.token(GOB1), { x: 2, y: 0 });
    Object.assign(w.token(GOB2), { x: 4, y: 0 });
    Object.assign(w.token(ORC), { x: 5, y: 0 });
    expect(await w.cast('chain-lightning', [GOB1, ORC])).toStrictEqual(refused('out_of_range'));
    w.roll(9, 1, 1, 1);
    ok(await w.cast('chain-lightning', [GOB2, GOB1, ORC]));
  });
});

test('a spell that harms in two ways rolls each, with a single save', async () => {
  const w = await casting();
  w.roll(9, 5, 1);
  ok(await w.cast('ice-storm', [ORC]));
  expect(w.specs()).toStrictEqual(['8d6', '4d6', '1d20+0']);
  expect(w.hp(ORC)).toBe(16);
});

describe('a spell with an area', () => {
  test('catches whoever is in it, friends and its own caster too, with one roll of damage', async () => {
    const w = await casting();
    w.roll(9, 1, 20, 1);
    const reply = await w.cast('fireball', { x: 1, y: 1 });
    expect(reply).toMatchObject({
      cast: {
        level: 3,
        saves: [
          { tokenId: ARIA, damage: 9 },
          { tokenId: BRAN, damage: 4 },
          { tokenId: GOB1, damage: 9 },
        ],
      },
    });
    expect([w.hp(ARIA), w.hp(BRAN), w.hp(GOB1), w.hp(GOB2)]).toStrictEqual([1, 8, 21, 30]);
    expect(w.combats.slots).toStrictEqual([{ characterId: 'ch-aria', key: '3', was: 1 }]);
    const [said, drawn] = w.lines();
    expect(said).toMatchObject({
      kind: 'award',
      visibility: 'all',
      body: { who: ['Aria'], of: 'spell', what: 'fireball', amount: 3 },
    });
    expect(drawn).toMatchObject({
      kind: 'combat_area',
      body: { shape: 'sphere', damage_type_id: 'fire' },
    });
  });

  test('is not cast on somebody of the group when its player asked for that, and spends nothing', async () => {
    const w = await casting();
    for (const at of [{ x: 1, y: 1 }, [GOB1]]) {
      Object.assign(w.token(GOB1), { x: 1, y: 1 });
      w.wall({ x: 1, y: 1 }, { x: 2, y: 1 });
      expect(await w.cast('fireball', at, { sparesFriends: true })).toMatchObject(
        refused('friends_there'),
      );
    }
    expect(w.requests()).toStrictEqual([]);
    expect(w.combats.slots).toStrictEqual([]);
    expect(w.row(ARIA)).toMatchObject({ actionUsed: false });
    expect(w.lines()).toStrictEqual([]);
  });

  describe('that would catch a friend behind its target', () => {
    const inLine = async () => {
      const w = await casting();
      Object.assign(w.token(ARIA), { x: 2, y: 5 });
      Object.assign(w.token(GOB1), { x: 3, y: 4 });
      Object.assign(w.token(BRAN), { x: 4, y: 3 });
      return w;
    };
    const cells = async (w: Awaited<ReturnType<typeof inLine>>) => {
      const reply = await w.cast('burning-hands', [GOB1], { sparesFriends: true });
      expect(reply).toMatchObject(refused('friends_there'));
      return (reply as unknown as { from: { x: number; y: number }[] }).from;
    };

    test('says from which cells near it, it would not, and it is so', async () => {
      const w = await inLine();
      const from = await cells(w);
      expect(from).toHaveLength(3);
      for (const cell of from) {
        const there = await inLine();
        Object.assign(there.token(ARIA), cell);
        there.roll(9, 1, 1, 1);
        const reply = await there.cast('burning-hands', [GOB1], { sparesFriends: true });
        ok(reply);
        const { cast } = reply as Extract<ActReply, { ok: true }>;
        const hit = cast?.saves?.map(({ tokenId }) => tokenId);
        expect(hit).toContain(GOB1);
        expect(hit).not.toContain(BRAN);
      }
    });

    test('says none to who has no movement left', async () => {
      const w = await inLine();
      Object.assign(w.row(ARIA), { movedFeet: w.token(ARIA).speedFeet });
      expect(await cells(w)).toStrictEqual([]);
    });
  });

  test('of a foe never minds whom of the group it catches', async () => {
    const w = await casting();
    Object.assign(w.token(ARIA), { side: 'foe' });
    w.roll(9, 1, 1, 1);
    ok(await w.cast('fireball', { x: 1, y: 1 }, { sparesFriends: true }));
  });

  test('is cast when it can fall clear of the group, as its player asked', async () => {
    const w = await casting();
    w.roll(9, 1);
    expect(await w.cast('fireball', [ORC], { sparesFriends: true })).toMatchObject({
      cast: { saves: [{ tokenId: ORC }] },
    });
  });

  test('is centred on the creature it is aimed at', async () => {
    const w = await casting();
    w.roll(9, 1);
    expect(await w.cast('fireball', [ORC])).toMatchObject({ cast: { saves: [{ tokenId: ORC }] } });
  });

  test('spares who is behind a wall of where it bursts', async () => {
    const w = await casting();
    w.wall({ x: 2, y: 1 }, { x: 3, y: 1 });
    for (const y of [0, 2]) w.wall({ x: 2, y }, { x: 3, y });
    w.roll(9, 1, 1);
    const reply = await w.cast('fireball', { x: 2, y: 1 });
    expect(reply).toMatchObject({ cast: { saves: [{ tokenId: ARIA }, { tokenId: GOB1 }] } });
    expect(w.hp(GOB2)).toBe(30);
    const drawn = w.combats.events.find(({ kind }) => kind === 'combat_area');
    expect(drawn?.body.cells).toContain(cellCode({ x: 1, y: 1 }));
    expect(drawn?.body.cells).not.toContain(cellCode({ x: 3, y: 1 }));
  });

  test('goes no further than its range, nor past a wall, nor off the map', async () => {
    const w = await casting();
    expect(await w.cast('fireball', { x: 8, y: 1 })).toStrictEqual(refused('out_of_range'));
    expect(await w.cast('fireball', { x: 1, y: 8 })).toStrictEqual(refused('invalid_request'));
    expect(await w.cast('fireball', { x: 40, y: 1 })).toStrictEqual(refused('invalid_request'));
    for (let y = 0; y < 8; y += 1) w.wall({ x: 5, y }, { x: 6, y });
    expect(await w.cast('fireball', { x: 7, y: 1 })).toStrictEqual(refused('no_line_of_sight'));
    expect(w.requests()).toStrictEqual([]);
  });

  test('is not wasted where there is nobody, nor on the copy or the fallen', async () => {
    const w = await casting();
    expect(await w.cast('fireball', { x: 7, y: 6 })).toStrictEqual(refused('nobody_there'));
    w.token(ORC).copyOf = GOB1;
    expect(await w.cast('fireball', { x: 7, y: 1 })).toStrictEqual(refused('nobody_there'));
    Object.assign(w.token(ORC), { copyOf: null, hpCurrent: 0 });
    expect(await w.cast('fireball', { x: 7, y: 1 })).toStrictEqual(refused('nobody_there'));
  });

  test('from its caster runs towards what it is aimed at, and never burns the caster', async () => {
    const w = await casting();
    w.roll(9, 1, 1, 1);
    expect(await w.cast('burning-hands', [GOB1], {}, GM)).toMatchObject({
      cast: { saves: [{ tokenId: GOB1 }, { tokenId: GOB2 }, { tokenId: SHADE }] },
    });
    expect(w.hp(ARIA)).toBe(10);
  });

  test('from its caster must be aimed at another cell, and reach whoever it names', async () => {
    const w = await casting();
    expect(await w.cast('burning-hands', { x: 1, y: 1 })).toStrictEqual(refused('invalid_request'));
    expect(await w.cast('burning-hands', [ORC])).toStrictEqual(refused('out_of_range'));
    for (let y = 0; y < 8; y += 1) w.wall({ x: 2, y }, { x: 3, y });
    expect(await w.cast('burning-hands', [GOB2])).toStrictEqual(refused('no_line_of_sight'));
  });

  test('in a line reaches all along it', async () => {
    const w = await casting();
    w.roll(9, 1, 1, 1, 1);
    expect(await w.cast('lightning-bolt', { x: 2, y: 1 }, {}, GM)).toMatchObject({
      cast: { saves: [{ tokenId: GOB1 }, { tokenId: GOB2 }, { tokenId: ORC }, { tokenId: SHADE }] },
    });
  });

  test.each([
    ['the right', { x: 7, y: 3 }, [5, 6, 7], [2, 3, 4]],
    ['the left', { x: 1, y: 3 }, [1, 2, 3], [2, 3, 4]],
    ['above', { x: 4, y: 0 }, [3, 4, 5], [0, 1, 2]],
    ['below', { x: 4, y: 7 }, [3, 4, 5], [4, 5, 6]],
    ['a corner', { x: 5, y: 4 }, [5, 6, 7], [4, 5, 6]],
  ])('in a cube goes next to its caster, on %s', async (_, point, xs, ys) => {
    const w = await casting();
    Object.assign(w.token(ARIA), { x: 4, y: 3 });
    Object.assign(w.token(ORC), { x: xs[1], y: ys[1] });
    w.roll(9, 1, 1, 1, 1, 1);
    ok(await w.cast('thunderwave', point));
    const drawn = w.lines().find(({ kind }) => kind === 'combat_area');
    expect(bodyOf(drawn as never).cells).toStrictEqual(
      ys.flatMap((y) => xs.map((x) => cellCode({ x, y }))),
    );
  });

  test('of a big caster goes next to all of it', async () => {
    const w = await casting();
    Object.assign(w.token(ARIA), { x: 4, y: 3, size: 2 });
    Object.assign(w.token(ORC), { x: 7, y: 3 });
    w.roll(9, 1);
    ok(await w.cast('thunderwave', { x: 9, y: 3 }));
    const drawn = w.lines().find(({ kind }) => kind === 'combat_area');
    expect(bodyOf(drawn as never).cells).toContain(cellCode({ x: 6, y: 3 }));
    expect(bodyOf(drawn as never).cells).not.toContain(cellCode({ x: 5, y: 3 }));
  });

  test('tells a player nothing of a creature the group does not see', async () => {
    const w = await casting();
    Object.assign(w.token(SHADE), { x: 7, y: 2 });
    w.roll(9, 1, 1);
    const reply = await w.cast('fireball', { x: 7, y: 1 });
    expect(reply).toMatchObject({ cast: { saves: [{ tokenId: ORC }] } });
    expect(w.hp(SHADE)).toBe(21);
    expect(await w.cast('fireball', [SHADE])).toStrictEqual(refused('nothing_left'));
    const gm = await casting();
    Object.assign(gm.token(SHADE), { x: 7, y: 2 });
    gm.roll(9, 1, 1);
    expect(await gm.cast('fireball', { x: 7, y: 1 }, {}, GM)).toMatchObject({
      cast: { saves: [{ tokenId: ORC }, { tokenId: SHADE }] },
    });
  });

  test('is not aimed by a player at a creature it does not see, nor at none', async () => {
    const w = await casting();
    expect(await w.cast('fireball', [SHADE])).toStrictEqual(refused('target_not_found'));
    expect(
      await w.cast('fireball', ['a0000000-0000-4000-8000-000000000099'], {}, GM),
    ).toStrictEqual(refused('target_not_found'));
    w.roll(9, 1, 1, 1);
    ok(await w.cast('fireball', [SHADE], {}, GM));
  });

  describe('aimed at a creature', () => {
    const caught = (reply: unknown) =>
      (reply as { cast: { saves: { tokenId: string }[] } }).cast.saves.map((one) => one.tokenId);
    const placed = async (at: Record<string, { x: number; y: number }>) => {
      const w = await casting();
      for (const id of [ARIA, BRAN, GOB1, GOB2, ORC, SHADE]) {
        Object.assign(w.token(id), at[id] ?? { x: 0, y: 7 });
      }
      w.roll(9, 1, 1, 1);
      return w;
    };

    test('falls to the side when that leaves a friend out', async () => {
      const w = await placed({ [ORC]: { x: 5, y: 1 }, [BRAN]: { x: 4, y: 1 } });
      expect(caught(await w.cast('fireball', [ORC]))).toStrictEqual([ORC]);
    });

    test('falls on it when nobody else is near', async () => {
      const w = await placed({ [ORC]: { x: 5, y: 3 } });
      ok(await w.cast('fireball', [ORC]));
      const drawn = w.lines().find(({ kind }) => kind === 'combat_area');
      const { cells } = bodyOf(drawn as never);
      expect(cells).toContain(cellCode({ x: 4, y: 3 }));
      expect(cells).toContain(cellCode({ x: 6, y: 3 }));
      expect(cells).toContain(cellCode({ x: 5, y: 4 }));
    });

    test('never leaves it for more foes elsewhere', async () => {
      const w = await placed({
        [ORC]: { x: 6, y: 7 },
        [GOB1]: { x: 4, y: 1 },
        [GOB2]: { x: 5, y: 1 },
      });
      expect(caught(await w.cast('fireball', [ORC]))).toStrictEqual([ORC]);
    });

    test('moves to catch one more foe with it', async () => {
      const w = await placed({ [ORC]: { x: 5, y: 1 }, [GOB1]: { x: 7, y: 1 } });
      expect(caught(await w.cast('fireball', [ORC]))).toStrictEqual([GOB1, ORC]);
    });
  });

  test('stops when its dice cannot be rolled', async () => {
    const w = await casting();
    w.dice.failNext('rate_limited');
    expect(await w.cast('fireball', [ORC])).toStrictEqual(refused('rate_limited'));
    expect(w.combats.slots).toStrictEqual([]);
  });
});

describe('an area aimed at nothing', () => {
  const caught = (reply: unknown) =>
    (reply as { cast: { saves: { tokenId: string }[] } }).cast.saves.map(({ tokenId }) => tokenId);

  test('falls where it catches the most foes', async () => {
    const w = await casting();
    Object.assign(w.token(ARIA), { x: 0, y: 7 });
    Object.assign(w.token(BRAN), { x: 1, y: 7 });
    w.roll(9, 1, 1);
    expect(caught(await w.cast('fireball', [], { targetIds: undefined }))).toStrictEqual([
      GOB1,
      GOB2,
    ]);
  });

  test('spares a friend before it catches one more foe', async () => {
    const w = await casting();
    Object.assign(w.token(ARIA), { x: 0, y: 7 });
    Object.assign(w.token(BRAN), { x: 3, y: 1 });
    Object.assign(w.token(GOB1), { x: 2, y: 1 });
    Object.assign(w.token(GOB2), { x: 4, y: 1 });
    Object.assign(w.token(ORC), { x: 6, y: 7 });
    w.roll(9, 1);
    const spared = caught(await w.cast('fireball', [], { targetIds: undefined }));
    expect(spared).toHaveLength(1);
    expect(spared).not.toContain(BRAN);
  });

  test('leaves a place with a friend for a later one without, though it catches no more', async () => {
    const w = await casting();
    Object.assign(w.token(ARIA), { x: 0, y: 5 });
    Object.assign(w.token(BRAN), { x: 0, y: 0 });
    Object.assign(w.token(GOB1), { x: 1, y: 0 });
    for (const id of [GOB2, ORC, SHADE]) Object.assign(w.token(id), { x: 30, y: 7 });
    w.roll(9, 1);
    expect(caught(await w.cast('fireball', [], { targetIds: undefined }))).toStrictEqual([GOB1]);
  });

  test('burns a friend when no foe can be reached without it, and counts none unseen', async () => {
    const w = await casting();
    Object.assign(w.token(ARIA), { x: 0, y: 0 });
    Object.assign(w.token(BRAN), { x: 1, y: 0 });
    Object.assign(w.token(GOB1), { x: 2, y: 0 });
    Object.assign(w.token(GOB2), { x: 7, y: 7 });
    Object.assign(w.token(ORC), { x: 7, y: 6 });
    Object.assign(w.token(SHADE), { x: 0, y: 6 });
    Object.assign(w.token(LIA), { x: 0, y: 7 });
    w.roll(9, 1, 1);
    expect(caught(await w.cast('burning-hands', [], { targetIds: undefined }))).toStrictEqual([
      BRAN,
      GOB1,
    ]);
    const none = await casting();
    for (const id of [GOB1, GOB2, ORC]) none.token(id).hpCurrent = 0;
    expect(await none.cast('fireball', [], { targetIds: undefined })).toStrictEqual(
      refused('nobody_there'),
    );
  });

  test('is only for a spell with one', async () => {
    const w = await casting();
    for (const id of ['fire-bolt', 'sacred-flame', 'magic-missile', 'healing-word']) {
      expect(await w.cast(id, [], { targetIds: undefined })).toStrictEqual(
        refused('invalid_request'),
      );
    }
  });
});

describe('a spell that heals', () => {
  test('adds the modifier of its caster and takes its bonus action', async () => {
    const w = await casting();
    w.token(BRAN).hpCurrent = 2;
    w.roll(5);
    expect(await w.cast('healing-word', [BRAN])).toMatchObject({
      cast: { level: 1, heals: [{ tokenId: BRAN, amount: 8, hitPoints: 10 }] },
    });
    expect(w.requests()[0]).toMatchObject({
      spec: '2d4+3',
      purpose: 'healing-word',
      visibility: 'public',
    });
    expect(w.hp(BRAN)).toBe(10);
    expect(w.row(ARIA)).toMatchObject({ bonusUsed: true, actionUsed: false });
    expect(amounts(w.lines(), 'heal')).toStrictEqual([8]);
  });

  test('wakes who was dying', async () => {
    const w = await casting();
    Object.assign(w.token(BRAN), { hpCurrent: 0, conditions: ['unconscious'] });
    w.roll(1);
    ok(await w.cast('healing-word', [BRAN]));
    expect(w.token(BRAN)).toMatchObject({ hpCurrent: 4, conditions: [] });
  });

  test('may heal its caster, and spends the slot of that same sheet', async () => {
    const w = await casting();
    w.token(ARIA).hpCurrent = 1;
    w.roll(5);
    ok(await w.cast('healing-word', [ARIA]));
    expect(w.hp(ARIA)).toBe(9);
    expect(w.combats.slots).toStrictEqual([{ characterId: 'ch-aria', key: '1', was: 1 }]);
  });

  test('is rolled once for all, each healed once, and skips who lacks nothing', async () => {
    const w = await casting();
    Object.assign(w.token(ARIA), { hpCurrent: 1 });
    w.token(GOB1).hpCurrent = 20;
    w.roll(5);
    const reply = await w.cast('mass-healing-word', [ARIA, BRAN, ARIA]);
    expect(reply).toMatchObject({ cast: { heals: [{ tokenId: ARIA, amount: 8 }] } });
    expect(w.specs()).toStrictEqual(['2d4+3']);
    expect(amounts(w.lines(), 'heal')).toStrictEqual([8]);
  });

  test('never takes hit points, however bad its caster is at it', async () => {
    const w = await casting();
    w.spells.known.set('healing-word', {
      ...(w.spells.known.get('healing-word') as DirectSpell),
      modifier: -4,
    });
    w.token(BRAN).hpCurrent = 2;
    w.roll(1);
    ok(await w.cast('healing-word', [BRAN]));
    expect(w.hp(BRAN)).toBe(2);
  });

  test('writes no conditions when it ends none', async () => {
    const w = await casting();
    const written: unknown[] = [];
    const { apply } = w.combats;
    w.combats.apply = async (input) => {
      written.push(...input.tokens);
      return apply(input);
    };
    w.token(BRAN).hpCurrent = 2;
    w.roll(1);
    ok(await w.cast('healing-word', [BRAN]));
    expect(written).toStrictEqual([{ id: BRAN, hpCurrent: 6 }]);
  });

  test('may give a number, and end what ails', async () => {
    const w = await casting();
    Object.assign(w.token(BRAN), { hpCurrent: 2, conditions: ['prone', 'poisoned', 'blinded'] });
    expect(await w.cast('heal', [BRAN])).toMatchObject({
      cast: { heals: [{ tokenId: BRAN, amount: 9, hitPoints: 11 }] },
    });
    expect(w.specs()).toStrictEqual([]);
    expect(w.token(BRAN)).toMatchObject({ hpCurrent: 11, conditions: ['prone'] });
    const told = w.lines().map(bodyOf);
    for (const condition_id of ['poisoned', 'blinded']) {
      expect(told).toContainEqual(expect.objectContaining({ what: 'condition_off', condition_id }));
    }
  });

  test('may be cast to end what ails who lacks nothing else', async () => {
    const w = await casting();
    Object.assign(w.token(BRAN), { conditions: ['poisoned'] });
    ok(await w.cast('heal', [BRAN]));
    expect(w.token(BRAN).conditions).toStrictEqual([]);
    expect(amounts(w.lines(), 'heal')).toStrictEqual([]);
    expect(await (await casting()).cast('heal', [BRAN])).toStrictEqual(refused('at_full_health'));
  });

  test('wakes who was dying, and ends what else ails', async () => {
    const w = await casting();
    Object.assign(w.token(BRAN), { hpCurrent: 0, conditions: ['unconscious', 'poisoned'] });
    ok(await w.cast('heal', [BRAN]));
    expect(w.token(BRAN)).toMatchObject({ hpCurrent: 9, conditions: [] });
  });

  test('is not wasted on who lacks nothing, nor cast on the dead, a copy or what has no hit points', async () => {
    const w = await casting();
    expect(await w.cast('healing-word', [BRAN])).toStrictEqual(refused('at_full_health'));
    Object.assign(w.token(BRAN), {
      hpCurrent: 0,
      deathSaves: { successes: 0, failures: 3, stable: false },
    });
    expect(await w.cast('healing-word', [BRAN])).toStrictEqual(refused('invalid_target'));
    Object.assign(w.token(GOB1), { hpCurrent: 3, copyOf: GOB2 });
    expect(await w.cast('healing-word', [GOB1])).toStrictEqual(refused('invalid_target'));
    Object.assign(w.token(GOB1), { hpCurrent: null, copyOf: null });
    expect(await w.cast('healing-word', [GOB1])).toStrictEqual(refused('invalid_target'));
    expect(w.requests()).toStrictEqual([]);
  });

  test('is rolled in secret when nobody sees its caster', async () => {
    const w = await casting();
    Object.assign(w.token(ARIA), { side: 'foe', hidden: true });
    w.token(BRAN).hpCurrent = 2;
    w.roll(5);
    ok(await w.cast('healing-word', [BRAN], {}, GM));
    expect(w.requests()[0]?.visibility).toBe('gm');
  });

  test('stops when its dice cannot be rolled', async () => {
    const w = await casting();
    w.token(BRAN).hpCurrent = 2;
    w.dice.failNext('conflict');
    expect(await w.cast('healing-word', [BRAN])).toStrictEqual(refused('conflict'));
  });
});

describe('who and what a spell may be cast at', () => {
  test('is what its caster reaches and sees, not itself nor the fallen', async () => {
    const w = await casting();
    expect(await w.cast('fire-bolt', [ARIA])).toStrictEqual(refused('invalid_target'));
    expect(await w.cast('sacred-flame', [ARIA])).toStrictEqual(refused('invalid_target'));
    expect(await w.cast('magic-missile', [SHADE])).toStrictEqual(refused('target_not_found'));
    w.token(GOB1).hpCurrent = 0;
    expect(await w.cast('magic-missile', [GOB1])).toStrictEqual(refused('invalid_target'));
    Object.assign(w.token(ORC), { x: 7 });
    w.roll(5, 1);
    ok(await w.cast('sacred-flame', [ORC]));
    const far = await casting();
    Object.assign(far.token(ORC), { x: 8 });
    expect(await far.cast('sacred-flame', [ORC])).toStrictEqual(refused('out_of_range'));
    for (let y = 0; y < 8; y += 1) far.wall({ x: 2, y }, { x: 3, y });
    expect(await far.cast('sacred-flame', [GOB2])).toStrictEqual(refused('no_line_of_sight'));
  });

  test('is not a cell when the spell has no area, nor two creatures when it has one', async () => {
    const w = await casting();
    expect(await w.cast('fire-bolt', { x: 2, y: 1 })).toStrictEqual(refused('invalid_request'));
    expect(await w.cast('sacred-flame', { x: 2, y: 1 })).toStrictEqual(refused('invalid_request'));
    expect(await w.cast('fireball', [GOB1, GOB2])).toStrictEqual(refused('invalid_request'));
  });
});

describe('when a spell may be cast', () => {
  test('is with the sheet of its caster and the level that was asked for', async () => {
    const w = await casting();
    expect(await w.cast('wish', [GOB1], { slotLevel: 9 })).toStrictEqual(
      refused('spell_not_ready'),
    );
    expect(w.spells.asked).toStrictEqual([
      {
        campaignId: CAMPAIGN,
        characterId: 'ch-aria',
        spellId: 'wish',
        level: 9,
        metamagic: undefined,
      },
    ]);
  });

  test('is never for a creature without a sheet', async () => {
    const w = await casting();
    w.passTo(GOB1);
    const cast = { kind: 'cast', spellId: 'fire-bolt', targetIds: [ARIA] };
    expect(await w.act(GM, cast, { tokenId: GOB1 })).toStrictEqual(refused('spell_not_ready'));
    expect(w.spells.asked).toStrictEqual([]);
  });

  test('is while its caster can act, but not with the action of a surge', async () => {
    const w = await casting();
    w.token(ARIA).conditions = ['paralyzed'];
    expect(await w.cast('fire-bolt', [GOB1])).toStrictEqual(refused('cannot_act'));
    w.token(ARIA).conditions = [];
    w.row(ARIA).surged = true;
    expect(await w.cast('fire-bolt', [GOB1])).toStrictEqual(refused('nothing_left'));
    w.token(BRAN).hpCurrent = 2;
    w.roll(5);
    ok(await w.cast('healing-word', [BRAN]));
  });

  test('is not after an attack, though more attacks are left', async () => {
    const w = await casting();
    w.roll(2);
    ok(await w.swing(ANA, GOB1));
    expect(await w.cast('fire-bolt', [GOB1])).toStrictEqual(refused('nothing_left'));
  });

  test('is once for each time it is asked: the same again changes nothing', async () => {
    const w = await casting();
    w.roll(7);
    const key = w.nextKey();
    const cast = { kind: 'cast', spellId: 'magic-missile', targetIds: [GOB1] };
    ok(await w.act(ANA, cast, { key }));
    expect(await w.act(ANA, cast, { key })).toMatchObject({ ok: true, replayed: true });
    expect(w.combats.slots).toHaveLength(1);
  });

  test('is by a companion with its own character', async () => {
    const w = await casting();
    w.row(ARIA).seatId = 's1';
    w.roll(5, 1);
    const reply = await w
      .aiAs(companionSeat('s1'))
      .act(CAMPAIGN, 'k', ARIA, { kind: 'cast', spellId: 'sacred-flame', targetIds: [GOB1] });
    expect(reply).toMatchObject({ ok: true, cast: { spellId: 'sacred-flame' } });
  });
});

test('the defences of a creature count against a spell', async () => {
  const w = await casting();
  w.fighters.fighters.set(GOB1, {
    ...goblin,
    defences: { immunities: [], resistances: ['radiant'], vulnerabilities: [] },
  });
  w.roll(9, 1);
  ok(await w.cast('sacred-flame', [GOB1]));
  expect(w.hp(GOB1)).toBe(26);
});

describe('what a spell writes', () => {
  /** The kinds of its lines, and what it changes of the sheets. */
  async function written(
    spellId: string,
    at: string[] | { x: number; y: number },
    naturals: number[],
    hurt: string[] = [],
  ) {
    const w = await casting();
    for (const id of hurt) w.token(id).hpCurrent = 3;
    const inputs: Parameters<typeof w.combats.apply>[0][] = [];
    const { apply } = w.combats;
    w.combats.apply = async (input) => {
      inputs.push(input);
      return apply(input);
    };
    w.roll(...naturals);
    ok(await w.cast(spellId, at));
    const [{ sheets, events }] = inputs as [(typeof inputs)[number]];
    return { sheets, kinds: events.map(({ kind }) => kind) };
  }
  const slot = (key: string) => ({ characterId: 'ch-aria', slot: { key, was: 1 } });

  test('is, for a cantrip, only what it did', async () => {
    expect(await written('fire-bolt', [ORC], [15, 9])).toStrictEqual({
      sheets: [],
      kinds: ['combat_roll', 'combat_roll'],
    });
    expect(await written('sacred-flame', [ORC], [9, 1])).toStrictEqual({
      sheets: [],
      kinds: ['combat_roll', 'combat_effect'],
    });
  });

  test('is, for darts, what each creature lost', async () => {
    expect(await written('magic-missile', [BRAN, GOB1], [4, 4])).toStrictEqual({
      sheets: [{ characterId: 'ch-bran', current: 6, temporary: 0 }, slot('1')],
      kinds: ['award', 'combat_effect', 'combat_effect'],
    });
  });

  test('is, for a cure, only the sheets there are', async () => {
    expect(await written('mass-healing-word', [BRAN, GOB1], [5], [BRAN, GOB1])).toStrictEqual({
      sheets: [{ characterId: 'ch-bran', current: 11 }, slot('3')],
      kinds: ['award', 'combat_effect', 'combat_effect'],
    });
  });
});

test('the game master may aim a spell at a creature the group does not see', async () => {
  const w = await casting();
  w.roll(4);
  ok(await w.cast('magic-missile', [SHADE], {}, GM));
  expect(w.hp(SHADE)).toBeLessThan(30);
});

describe('what the features of the caster change', () => {
  const known = (w: Awaited<ReturnType<typeof casting>>, id: string, over: Partial<DirectSpell>) =>
    w.spells.known.set(id, { ...(w.spells.known.get(id) as DirectSpell), ...over });

  test('a bolt that misses does half', async () => {
    const w = await casting();
    known(w, 'fire-bolt', { halfOnMiss: true });
    w.roll(2, 9);
    expect(await w.cast('fire-bolt', [ORC])).toMatchObject({
      cast: { attacks: [{ targetId: ORC, outcome: 'miss', damage: 4 }] },
    });
    expect(w.hp(ORC)).toBe(26);
    expect(w.requests()[1]).toMatchObject({ purpose: 'fire-bolt', visibility: 'public' });
    expect(w.lines().map(({ kind }) => kind)).toStrictEqual([
      'combat_roll',
      'combat_roll',
      'combat_effect',
    ]);
    expect(w.specs()).toStrictEqual(['2d20kl1+6', '2d10']);
  });

  test('a bolt that misses may fell who it grazes, and is rolled in secret when nobody sees it', async () => {
    const w = await casting();
    known(w, 'fire-bolt', { halfOnMiss: true });
    w.token(ORC).hpCurrent = 4;
    Object.assign(w.token(ARIA), { side: 'foe', hidden: true });
    w.roll(2, 9);
    expect(await w.cast('fire-bolt', [ORC], {}, GM)).toMatchObject({
      cast: { attacks: [{ damage: 4, fell: 'down' }] },
    });
    expect(w.requests()[1]?.visibility).toBe('gm');
  });

  test('a bolt that misses a copy does nothing, and one that never grazes neither', async () => {
    const w = await casting();
    known(w, 'fire-bolt', { halfOnMiss: true });
    w.token(ORC).copyOf = GOB1;
    w.roll(2);
    ok(await w.cast('fire-bolt', [ORC]));
    const plain = await casting();
    plain.roll(2);
    ok(await plain.cast('fire-bolt', [ORC]));
    expect([w.requests().length, plain.requests().length]).toStrictEqual([1, 1]);
  });

  test('a bolt that misses stops when its dice cannot be rolled', async () => {
    const w = await casting();
    known(w, 'fire-bolt', { halfOnMiss: true });
    w.roll(2);
    w.dice.failOnRequest(w.dice.requests.length + 2, 'rate_limited');
    expect(await w.cast('fire-bolt', [ORC])).toStrictEqual(refused('rate_limited'));
    expect(w.row(ARIA).actionUsed).toBe(false);
  });

  test('a bolt that hits does its damage and no more', async () => {
    const w = await casting();
    known(w, 'fire-bolt', { halfOnMiss: true });
    w.roll(15, 9);
    ok(await w.cast('fire-bolt', [ORC]));
    expect(w.hp(ORC)).toBe(21);
    expect(w.specs()).toStrictEqual(['2d20kl1+6', '2d10']);
  });

  test('only the first ray that lands hits harder', async () => {
    const w = await casting();
    known(w, 'scorching-ray', { once: 3 });
    w.roll(2, 15, 4, 15, 4);
    ok(await w.cast('scorching-ray', [ORC]));
    expect(w.specs()).toStrictEqual(
      ['1d20+6', '1d20+6', '2d6+3', '1d20+6', '2d6'].map((spec) => spec.replace('1d20', '2d20kl1')),
    );
  });

  test('only the darts of the first creature hit harder', async () => {
    const w = await casting();
    known(w, 'magic-missile', { once: 3 });
    w.roll(4, 4);
    ok(await w.cast('magic-missile', [GOB1, GOB2]));
    expect(w.specs()).toStrictEqual(['2d4+5', '1d4+1']);
  });

  test('an area leaves out the friends it can, and never a foe', async () => {
    for (const [spares, caught] of [
      [0, [BRAN, LIA, GOB1]],
      [1, [LIA, GOB1]],
      [4, [GOB1]],
    ] as const) {
      const w = await casting();
      known(w, 'fireball', { spares });
      Object.assign(w.token(BRAN), { x: 3, y: 0 });
      Object.assign(w.token(LIA), { x: 4, y: 0 });
      Object.assign(w.token(GOB1), { x: 3, y: 1 });
      for (const id of [GOB2, ORC, SHADE]) Object.assign(w.token(id), { x: 9, y: 9 });
      const before = new Map([BRAN, LIA, GOB1].map((id) => [id, w.hp(id)]));
      w.roll(9, ...caught.map(() => 1));
      ok(await w.cast('fireball', { x: 3, y: 0 }));
      const hurt = [BRAN, LIA, GOB1].filter((id) => w.hp(id) !== before.get(id));
      expect(hurt).toStrictEqual(caught);
    }
  });

  test('who heals another recovers too, on top of its own share', async () => {
    const w = await casting();
    known(w, 'mass-healing-word', { healsCaster: 2, dice: '1' });
    Object.assign(w.token(ARIA), { hpCurrent: 3 });
    Object.assign(w.token(LIA), { hpCurrent: 5 });
    expect(await w.cast('mass-healing-word', [ARIA, LIA])).toMatchObject({
      cast: {
        heals: [
          { tokenId: ARIA, amount: 4 },
          { tokenId: LIA, amount: 4 },
          { tokenId: ARIA, amount: 2, hitPoints: 9 },
        ],
      },
    });
    expect(w.hp(ARIA)).toBe(9);
    expect(w.specs()).toStrictEqual([]);
  });

  test('who heals only itself recovers no more', async () => {
    const w = await casting();
    known(w, 'healing-word', { healsCaster: 2, dice: '1' });
    Object.assign(w.token(ARIA), { hpCurrent: 3 });
    ok(await w.cast('healing-word', [ARIA]));
    expect(w.hp(ARIA)).toBe(7);
  });
});

describe('a spell that lasts', () => {
  /** With what it writes of the sheets. */
  async function lasting(spellId: string, at?: string[] | { x: number; y: number }) {
    const w = await casting();
    const sheets: SheetChange[] = [];
    const { apply } = w.combats;
    w.combats.apply = async (input) => {
      sheets.push(...input.sheets);
      return apply(input);
    };
    w.roll(9, 1, 1, 1, 1);
    const reply = await w.cast(spellId, at ?? [], at ? {} : { targetIds: undefined });
    return { w, reply, own: sheets };
  }
  const slot = (key: string) => ({ key, was: 1 });

  test('does what it does as it appears, and is kept where it fell', async () => {
    const { w, reply, own } = await lasting('moonbeam', [ORC]);
    expect(reply).toMatchObject({ cast: { saves: [{ tokenId: ORC }], lasts: true } });
    expect(w.token(ORC).conditions).toStrictEqual(['restrained']);
    expect(own).toStrictEqual([
      {
        characterId: 'ch-aria',
        slot: slot('2'),
        concentration: {
          spellId: 'moonbeam',
          level: 2,
          lasting: {
            name: 'moonbeam',
            when: 'end',
            save: { abilityId: 'dex', dc: 14 },
            damage: { dice: '8d6', damageTypeId: 'fire' },
            halfOnSuccess: false,
            conditionId: 'restrained',
            reach: { area: { shape: 'sphere', feet: 5, x: 7, y: 1 }, beyondFeet: 0 },
            spares: [],
          },
        },
      },
    ]);
  });

  test('may be sent where there is nobody yet', async () => {
    const { reply, own } = await lasting('moonbeam', { x: 6, y: 6 });
    expect(reply).toMatchObject({ ok: true, cast: { saves: [], lasts: true } });
    expect(own).toHaveLength(1);
  });

  describe('and takes up a cell', () => {
    const restsAt = (own: SheetChange[]) => own[0]?.concentration?.lasting?.reach;
    const at = (x: number, y: number) => ({
      area: { shape: 'cube', feet: 5, x, y },
      beyondFeet: 5,
    });

    test('rests on it when it is free, and hurts nobody yet', async () => {
      const { w, reply, own } = await lasting('sphere', { x: 6, y: 6 });
      expect(reply).toMatchObject({ ok: true, cast: { saves: [], lasts: true, again: 'bonus' } });
      expect(w.requests()).toStrictEqual([]);
      expect(restsAt(own)).toStrictEqual(at(6, 6));
      expect(w.lines().map(({ kind }) => kind)).toStrictEqual(['award', 'combat_area']);
    });

    test('rests beside whom it is sent to, on the side of its caster', async () => {
      const { w, reply, own } = await lasting('sphere', [ORC]);
      expect(reply).toMatchObject({ ok: true, cast: { saves: [] } });
      const { x, y } = w.token(ORC);
      const { area } = restsAt(own) as { area: { x: number; y: number } };
      expect(area).toMatchObject({ x: x - 1 });
      expect(Math.abs(area.y - y)).toBeLessThanOrEqual(1);
      const [, drawn] = w.lines();
      expect(bodyOf(drawn as never).cells).toHaveLength(1);
    });

    test('goes over whoever it is moved onto', async () => {
      const { w, reply, own } = await lasting('sphere-again', [ORC]);
      expect(reply).toMatchObject({ cast: { saves: [{ tokenId: ORC }] } });
      const { x, y } = w.token(ORC);
      expect(restsAt(own)).toStrictEqual(at(x, y));
    });

    test('is not cast where every cell around is taken', async () => {
      const w = await casting();
      const { x, y } = w.token(ORC);
      const crowd = [-1, 0, 1].flatMap((dx) =>
        [-1, 0, 1].map((dy, index) => ({
          ...w.token(GOB2),
          id: `a0000000-0000-4000-8000-0000000009${dx + 1}${index}`,
          x: x + dx,
          y: y + dy,
        })),
      );
      w.boards.board.tokens = [...w.boards.board.tokens, ...crowd];
      expect(await w.cast('sphere', [ORC])).toStrictEqual(refused('no_room'));
      expect(w.combats.slots).toStrictEqual([]);
    });

    test('never goes through a wall to rest', async () => {
      const w = await casting();
      const { x, y } = w.token(ORC);
      const crowd = [
        [-1, -1],
        [-1, 0],
        [-1, 1],
        [0, -1],
        [0, 1],
      ].map(([dx = 0, dy = 0], index) => ({
        ...w.token(GOB2),
        id: `a0000000-0000-4000-8000-00000000090${index}`,
        x: x + dx,
        y: y + dy,
      }));
      w.boards.board.tokens = [...w.boards.board.tokens, ...crowd];
      for (const dy of [-1, 0, 1]) w.wall({ x, y: y + dy }, { x: x + 1, y: y + dy });
      expect(await w.cast('sphere', [ORC])).toStrictEqual(refused('no_room'));
    });
  });

  test('around its caster hurts nobody yet, and leaves out the friends it sees', async () => {
    const { w, reply, own } = await lasting('spirits');
    expect(reply).toMatchObject({ ok: true, cast: { spellId: 'spirits', level: 3, lasts: true } });
    expect(w.requests()).toStrictEqual([]);
    expect(w.lines().map(({ kind }) => kind)).toStrictEqual(['award']);
    expect(own).toStrictEqual([
      {
        characterId: 'ch-aria',
        slot: slot('3'),
        concentration: {
          spellId: 'spirits',
          level: 3,
          lasting: {
            name: 'spirits',
            when: 'end',
            save: { abilityId: 'wis', dc: 14 },
            damage: { dice: '3d8', damageTypeId: 'radiant' },
            halfOnSuccess: true,
            conditionId: null,
            reach: { aroundFeet: 15 },
            spares: [BRAN, LIA],
          },
        },
      },
    ]);
  });

  test('is not one that is over as it falls', async () => {
    const { reply, own } = await lasting('fireball', [ORC]);
    expect(reply).toMatchObject({ ok: true });
    expect(reply).not.toHaveProperty('cast.lasts');
    expect(own).toStrictEqual([{ characterId: 'ch-aria', slot: slot('3') }]);
  });

  test('is only kept up when it does nothing by itself, though it takes no slot', async () => {
    const { reply, own } = await lasting('mind-spike', [ORC]);
    expect(reply).not.toHaveProperty('cast.lasts');
    expect(own).toStrictEqual([
      { characterId: 'ch-aria', concentration: { spellId: 'mind-spike', level: 2 } },
    ]);
  });
});

describe('a spell that is done again', () => {
  /** What it writes, besides doing it. */
  const writing = (w: Awaited<ReturnType<typeof casting>>) => {
    const written: Parameters<typeof w.combats.apply>[0][] = [];
    const { apply } = w.combats;
    w.combats.apply = async (input) => {
      written.push(input);
      return apply(input);
    };
    return written;
  };

  test('gives its caster half of what it takes', async () => {
    const w = await casting();
    w.boards.board.tokens = [...w.boards.board.tokens].reverse();
    const written = writing(w);
    w.token(ARIA).hpCurrent = 4;
    w.roll(15, 9);
    expect(await w.cast('drain', [GOB1])).toMatchObject({
      cast: {
        attacks: [{ targetId: GOB1, damage: 9 }],
        heals: [{ tokenId: ARIA, amount: 4, hitPoints: 8 }],
      },
    });
    expect([w.hp(ARIA), w.hp(GOB1)]).toStrictEqual([8, 21]);
    expect(amounts(w.lines(), 'heal')).toStrictEqual([4]);
    expect(written[0]?.tokens).toContainEqual(expect.objectContaining({ id: ARIA, hpCurrent: 8 }));
    expect(written[0]?.sheets).toContainEqual({ characterId: 'ch-aria', current: 8 });
  });

  test('is the only one that gives something back', async () => {
    const w = await casting();
    w.token(ARIA).hpCurrent = 4;
    w.roll(15, 9);
    expect(await w.cast('shocking-grasp', [GOB1])).not.toHaveProperty('cast.heals');
    expect(w.hp(ARIA)).toBe(4);
  });

  test('gives nothing for a miss, nor to who lacks nothing', async () => {
    const missed = await casting();
    missed.token(ARIA).hpCurrent = 4;
    missed.roll(1);
    expect(await missed.cast('drain', [GOB1])).not.toHaveProperty('cast.heals');
    expect(missed.hp(ARIA)).toBe(4);
    const whole = await casting();
    whole.token(ARIA).hpCurrent = whole.token(ARIA).hpMax;
    whole.roll(15, 9);
    expect(await whole.cast('drain', [GOB1])).not.toHaveProperty('cast.heals');
    expect(amounts(whole.lines(), 'heal')).toStrictEqual([]);
  });

  test('is only made ready by casting it, and hits when it is done again', async () => {
    const w = await casting();
    const written = writing(w);
    const lit = await w.cast('blade', [], { targetIds: undefined });
    expect((lit as { cast: object }).cast).toStrictEqual({
      spellId: 'blade',
      level: 2,
      again: 'action',
    });
    expect(w.requests()).toStrictEqual([]);
    expect(w.lines().map(({ kind }) => kind)).toStrictEqual(['award']);
    expect(written[0]?.sheets).toStrictEqual([
      { characterId: 'ch-aria', slot: { key: '2', was: 1 } },
    ]);
    expect(w.combats.slots).toHaveLength(1);
    expect(w.row(ARIA)).toMatchObject({ bonusUsed: true, actionUsed: false });
    expect(await w.cast('blade-lit', [], { targetIds: undefined })).toStrictEqual(
      refused('invalid_request'),
    );
    w.roll(15, 9);
    expect(await w.cast('blade-lit', [GOB1])).toMatchObject({
      cast: { attacks: [{ outcome: 'hit' }], again: 'action' },
    });
    expect(w.row(ARIA).actionUsed).toBe(true);
    expect(w.combats.slots).toHaveLength(1);
  });
});

const ORC_GONE = 'd0000000-0000-4000-8000-0000000000ff';

describe('a spell added to a blow', () => {
  const smite = async (
    marks: string[],
    { type = 'humanoid', at = undefined as string[] | undefined } = {},
  ) => {
    const w = await casting();
    Object.assign(w.row(ARIA), { marks, actionUsed: true });
    const goblin = w.fighters.fighters.get(GOB1);
    w.fighters.fighters.set(GOB1, { ...goblin, creatureTypeId: type } as never);
    w.roll(9);
    const reply = await w.cast('smite', at ?? [], at ? {} : { targetIds: undefined });
    return { w, reply, specs: w.specs() };
  };
  const hit = (id: string) => `hit-${id}`;

  test('hurts whoever took it, with a bonus action and its slot', async () => {
    const { w, reply, specs } = await smite([hit(GOB2), 'melee', 'crit', hit(GOB1), 'melee']);
    expect(reply).toMatchObject({
      cast: { spellId: 'smite', level: 1, saves: [{ tokenId: GOB1, damage: 9 }] },
    });
    expect(specs).toStrictEqual(['2d8']);
    expect([w.hp(GOB1), w.hp(GOB2)]).toStrictEqual([21, 30]);
    expect(w.row(ARIA)).toMatchObject({ bonusUsed: true });
    expect(w.combats.slots).toHaveLength(1);
  });

  test('rolls more against those it is made for, and twice the dice after a critical hit', async () => {
    const blow = [hit(GOB1), 'melee'];
    expect((await smite(blow, { type: 'undead' })).specs).toStrictEqual(['3d8']);
    expect((await smite([...blow, 'crit'])).specs).toStrictEqual(['4d8']);
    expect((await smite([...blow, 'crit'], { type: 'fiend' })).specs).toStrictEqual(['6d8']);
  });

  test('is the same against all when it is made for none', async () => {
    const w = await casting();
    Object.assign(w.row(ARIA), { marks: [hit(GOB1), 'melee'] });
    w.roll(9);
    ok(await w.cast('plain-smite', [GOB1]));
    expect(w.specs()).toStrictEqual(['2d6']);
  });

  test('stops, with nothing spent, when its dice cannot be rolled', async () => {
    const w = await casting();
    Object.assign(w.row(ARIA), { marks: [hit(GOB1), 'melee'] });
    w.dice.failNext('rate_limited');
    expect(await w.cast('smite', [GOB1])).toStrictEqual(refused('rate_limited'));
    expect(w.combats.slots).toStrictEqual([]);
  });

  test('needs a melee blow that landed on the one it names, still up', async () => {
    for (const marks of [
      [],
      [hit(GOB1)],
      [hit(GOB2), 'melee', hit(GOB1)],
      [hit(ORC_GONE), 'melee'],
    ]) {
      const { w, reply } = await smite(marks);
      expect(reply).toStrictEqual(refused('invalid_target'));
      expect(w.combats.slots).toStrictEqual([]);
    }
    const blow = [hit(GOB1), 'melee'];
    expect((await smite(blow, { at: [GOB2] })).reply).toStrictEqual(refused('invalid_target'));
    expect((await smite(blow, { at: [GOB1] })).reply).toMatchObject({ ok: true });
    const fallen = await casting();
    Object.assign(fallen.row(ARIA), { marks: blow });
    fallen.token(GOB1).hpCurrent = 0;
    expect(await fallen.cast('smite', [], { targetIds: undefined })).toStrictEqual(
      refused('invalid_target'),
    );
  });
});

describe('an innate sorcery let loose', () => {
  /** What the attack rolls, and the difficulty of the burst. */
  const cast = async (bolt: string, fire: string, conditions: string[]) => {
    const rolling = await casting();
    Object.assign(rolling.token(ARIA), { x: 1, y: 7, conditions });
    rolling.roll(12, 5);
    await rolling.cast(bolt, [ORC]);
    const bursting = await casting();
    bursting.token(ARIA).conditions = conditions;
    bursting.roll(9, 5);
    await bursting.cast(fire, [ORC]);
    const [save] = bursting
      .lines()
      .map(bodyOf)
      .filter(({ what }) => what === 'save');
    return [rolling.specs()[0], save?.against];
  };

  test('favours the spells of a sorcerer, and no other', async () => {
    const loose = ['innate-sorcery'];
    expect(await cast('wild-bolt', 'wild-burst', loose)).toStrictEqual(['2d20kh1+6', 15]);
    expect(await cast('wild-bolt', 'wild-burst', [])).toStrictEqual(['1d20+6', 14]);
    expect(await cast('fire-bolt', 'fireball', loose)).toStrictEqual(['1d20+6', 14]);
  });
});

describe('a spell of a sorcerer with a metamagic', () => {
  test('pays its points one by one after the slot, and says so', async () => {
    const w = await casting();
    w.roll(15, 9);
    await w.cast('quick', [GOB1]);
    expect(w.combats.slots.map(({ key, was }) => [key, was])).toStrictEqual([
      ['1', 1],
      ['sorcery-points', 1],
      ['sorcery-points', 2],
    ]);
    const awards = w.lines().filter(({ kind }) => kind === 'award');
    expect(awards.map(bodyOf)).toMatchObject([
      { of: 'spell', what: 'quick' },
      { of: 'sorcery', what: 'Conjuro acelerado', amount: -2 },
    ]);
  });

  test('is resisted with disadvantage by the one it is aimed at, or by a foe', async () => {
    const saves = async (spellId: string, at?: string[]) => {
      const w = await casting();
      Object.assign(w.token(GOB2), { x: w.token(GOB1).x + 1, y: w.token(GOB1).y });
      w.roll(9, 5, 5, 5, 5);
      await w.cast(spellId, at ?? [], at ? {} : { targetIds: undefined });
      return w.specs().filter((spec) => spec.includes('d20'));
    };
    expect(
      (await saves('heavy-burst', [GOB2])).filter((spec) => spec.includes('kl1')),
    ).toHaveLength(1);
    expect((await saves('heavy-burst')).filter((spec) => spec.includes('kl1'))).toHaveLength(1);
    expect((await saves('fireball', [GOB2])).filter((spec) => spec.includes('kl1'))).toHaveLength(
      0,
    );
    expect(await saves('heavy-touch', [GOB1])).toStrictEqual([expect.stringContaining('2d20kl1')]);
  });
});

describe('a spell that is hard to resist and names nobody', () => {
  test('is so for the first foe it catches, and not for a friend', async () => {
    const w = await casting();
    w.roll(9, 5, 5, 5, 5);
    const reply = await w.cast('heavy-burst', { x: 1, y: 1 });
    const caught = reply.ok ? reply.cast?.saves?.map(({ tokenId }) => tokenId) : [];
    expect(caught).toStrictEqual([ARIA, BRAN, GOB1]);
    const saves = w.specs().filter((spec) => spec.includes('d20'));
    expect(saves.map((spec) => spec.includes('kl1'))).toStrictEqual([false, false, true]);
  });

  test('may fall where there is nobody yet', async () => {
    const w = await casting();
    w.roll(9);
    expect(await w.cast('heavy-beam', { x: 6, y: 6 })).toMatchObject({ ok: true });
  });
});

describe('the slots of a turn', () => {
  test('are one, though a cantrip or a spell with no slot may follow', async () => {
    const w = await casting();
    w.roll(15, 9, 15, 9, 15, 9);
    expect(await w.cast('quick', [GOB1])).toMatchObject({ ok: true });
    expect(w.row(ARIA).marks).toContain('slot');
    expect(await w.cast('fireball', [GOB1])).toStrictEqual(refused('one_slot_a_turn'));
    expect(await w.cast('free-bite', [GOB1])).toMatchObject({ ok: true });
    const other = await casting();
    other.roll(15, 9);
    await other.cast('free-bite', [GOB1]);
    expect(other.row(ARIA).marks).not.toContain('slot');
  });
});

describe('a spell that burns on', () => {
  const acid = {
    name: 'acid',
    casterId: ARIA,
    when: 'end',
    from: 1,
    damage: { dice: '3d4', damageTypeId: 'acid' },
    save: null,
  };

  test('is left on whom its ray hits, for its next turn', async () => {
    const w = await casting();
    w.roll(12, 9);
    ok(await w.cast('acid', [ORC]));
    expect(w.row(ORC).aftermath).toStrictEqual([acid]);
    expect(w.row(GOB1).aftermath).toStrictEqual([]);
  });

  test('is not when it misses, though it splashes, nor when it does no harm', async () => {
    const w = await casting();
    w.roll(2, 9);
    ok(await w.cast('acid', [ORC]));
    expect([w.hp(ORC), w.row(ORC).aftermath]).toStrictEqual([26, []]);
    const immune = await casting();
    immune.fighters.fighters.set(ORC, {
      ...(immune.fighters.fighters.get(ORC) as Fighter),
      defences: { immunities: ['acid'], resistances: [], vulnerabilities: [] },
    });
    immune.roll(12, 9);
    ok(await immune.cast('acid', [ORC]));
    expect(immune.row(ORC).aftermath).toStrictEqual([]);
  });

  test('is left on who fails its save, and on its own caster only from the next round', async () => {
    const w = await casting();
    w.roll(4, 1, 20, 1);
    ok(await w.cast('vitriol', { x: 1, y: 1 }));
    const from = (id: string) => w.row(id).aftermath.map((one) => one.from);
    expect([ARIA, BRAN, GOB1].map(from)).toStrictEqual([[2], [], [1]]);
    const immune = await casting();
    immune.fighters.fighters.set(GOB1, {
      ...(immune.fighters.fighters.get(GOB1) as Fighter),
      defences: { immunities: ['fire'], resistances: [], vulnerabilities: [] },
    });
    immune.roll(4, 1, 20, 1);
    ok(await immune.cast('vitriol', { x: 1, y: 1 }));
    expect(immune.row(GOB1).aftermath).toStrictEqual([]);
  });

  test('is left by a smite until it is saved', async () => {
    const w = await casting();
    Object.assign(w.row(ARIA), { marks: [`hit-${GOB1}`, 'melee'] });
    w.roll(5);
    ok(await w.cast('searing', [GOB1]));
    expect(w.row(GOB1).aftermath).toMatchObject([
      {
        name: 'searing',
        when: 'start',
        damage: { dice: '1d6' },
        save: { abilityId: 'con', dc: 14 },
      },
    ]);
  });
});

describe('a snare', () => {
  async function snared(...rolls: number[]) {
    const w = await casting();
    const sheets: SheetChange[] = [];
    const { apply } = w.combats;
    w.combats.apply = async (input) => {
      sheets.push(...input.sheets);
      return apply(input);
    };
    Object.assign(w.row(ARIA), { marks: [`hit-${GOB2}`] });
    w.roll(...rolls);
    return { ...w, sheets };
  }
  const slot = { key: '1', was: 1 };

  test('holds whoever took the last blow, and hurts it as each of its turns begins', async () => {
    const w = await snared(1);
    expect(await w.cast('snare', [], { targetIds: undefined })).toMatchObject({
      ok: true,
      cast: { level: 1, lasts: true, saves: [{ tokenId: GOB2, outcome: 'failure' }] },
    });
    expect(w.specs()).toStrictEqual(['1d20+0']);
    expect(w.hp(GOB2)).toBe(30);
    expect(w.token(GOB2).conditions).toStrictEqual(['restrained']);
    expect(w.sheets).toStrictEqual([
      {
        characterId: 'ch-aria',
        slot,
        concentration: {
          spellId: 'snare',
          level: 1,
          lasting: {
            name: 'snare',
            when: 'start',
            save: null,
            damage: { dice: '1d6', damageTypeId: 'piercing' },
            halfOnSuccess: false,
            conditionId: null,
            reach: { targetIds: [GOB2] },
            spares: [],
          },
        },
      },
    ]);
  });

  test('is over when it is saved, and its slot is spent', async () => {
    const w = await snared(20);
    const reply = await w.cast('snare', [GOB2]);
    expect(reply).toMatchObject({ ok: true, cast: { saves: [{ outcome: 'success' }] } });
    expect(reply).not.toHaveProperty('cast.lasts');
    expect(w.token(GOB2).conditions).toStrictEqual([]);
    expect(w.sheets).toStrictEqual([{ characterId: 'ch-aria', slot }]);
  });

  test('is easier to resist for a big one', async () => {
    const w = await snared(20);
    w.token(GOB2).size = 2;
    ok(await w.cast('snare', [], { targetIds: undefined }));
    expect(w.specs()).toStrictEqual(['2d20kh1+0']);
  });

  test('needs that blow, on the one it names, still up, and a die to roll', async () => {
    const w = await snared();
    expect(await w.cast('snare', [GOB1])).toStrictEqual(refused('invalid_target'));
    w.token(GOB2).hpCurrent = 0;
    expect(await w.cast('snare', [], { targetIds: undefined })).toStrictEqual(
      refused('invalid_target'),
    );
    expect(await (await casting()).cast('snare', [GOB2])).toStrictEqual(refused('invalid_target'));
    const stuck = await snared();
    stuck.dice.failNext('rate_limited');
    expect(await stuck.cast('snare', [], { targetIds: undefined })).toStrictEqual(
      refused('rate_limited'),
    );
    expect(stuck.sheets).toStrictEqual([]);
  });
});

describe('a reaction', () => {
  const later = (w: Awaited<ReturnType<typeof casting>>) => {
    Object.assign(w.combats.combat as object, { position: 2 });
  };

  test('is cast in the turn of another, once, and leaves the slot of its own turn free', async () => {
    const w = await casting();
    later(w);
    w.roll(11, 1);
    expect(await w.cast('rebuke', [GOB1])).toMatchObject({
      ok: true,
      cast: { level: 1, saves: [{ tokenId: GOB1, damage: 11 }] },
    });
    expect(w.row(ARIA)).toMatchObject({ reactionUsed: true, actionUsed: false, marks: [] });
    expect(await w.cast('rebuke', [GOB1])).toStrictEqual(refused('nothing_left'));
  });

  test('takes the slot of its own turn when it is cast in it', async () => {
    const w = await casting();
    w.roll(11, 1);
    ok(await w.cast('rebuke', [GOB1]));
    expect(w.row(ARIA).marks).toStrictEqual(['slot']);
  });

  test('is all that may be done out of turn, and only by its own player', async () => {
    const w = await casting();
    later(w);
    expect(await w.cast('fire-bolt', [GOB1])).toStrictEqual(refused('not_your_turn'));
    expect(await w.cast('quick', [GOB1])).toStrictEqual(refused('not_your_turn'));
    expect(await w.cast('rebuke', [GOB1], {}, BEN)).toStrictEqual(refused('not_your_turn'));
    expect(await w.swing(ANA, GOB1)).toStrictEqual(refused('not_your_turn'));
    expect(w.combats.slots).toStrictEqual([]);
  });
});

describe('a curse', () => {
  const lasting = {
    name: 'hex',
    when: 'hit',
    save: null,
    damage: { dice: '1d6', damageTypeId: 'necrotic' },
    halfOnSuccess: false,
    conditionId: null,
    reach: { targetIds: [GOB1] },
    spares: [],
  };
  const cursed = (w: Awaited<ReturnType<typeof casting>>, targetIds: string[]) => {
    const mine = w.fighters.fighters.get(ARIA) as Fighter;
    w.fighters.fighters.set(ARIA, { ...mine, curse: { targetIds, damage: lasting.damage } });
  };

  test('is kept up on its target, and hurts nobody yet', async () => {
    const w = await casting();
    const sheets: SheetChange[] = [];
    const { apply } = w.combats;
    w.combats.apply = (input) => {
      sheets.push(...input.sheets);
      return apply(input);
    };
    expect(await w.cast('hex', [GOB1])).toMatchObject({
      ok: true,
      cast: { spellId: 'hex', level: 1, lasts: true, again: 'bonus' },
    });
    expect(w.specs()).toStrictEqual([]);
    expect(w.hp(GOB1)).toBe(30);
    expect(sheets).toMatchObject([{ concentration: { spellId: 'hex', level: 1, lasting } }]);
    expect(w.lines().map(({ kind }) => kind)).toStrictEqual(['award']);
  });

  test('adds its dice to each hit on that creature, doubled by a critical, and to no other', async () => {
    const w = await casting();
    cursed(w, [GOB1]);
    w.roll(12, 11, 4);
    expect(await w.cast('fire-bolt', [GOB1])).toMatchObject({
      cast: { attacks: [{ damage: 15 }] },
    });
    expect(w.specs().slice(1)).toStrictEqual(['2d10', '1d6']);
    const crit = await casting();
    cursed(crit, [GOB1]);
    crit.roll(20, 9, 4);
    ok(await crit.cast('shocking-grasp', [GOB1]));
    expect(crit.specs().slice(1)).toStrictEqual(['2d8', '2d6']);
    const other = await casting();
    cursed(other, [GOB2]);
    other.roll(12, 11);
    ok(await other.cast('fire-bolt', [GOB1]));
    expect(other.specs().slice(1)).toStrictEqual(['2d10']);
  });

  test('passes to another only once the one that had it falls', async () => {
    const w = await casting();
    cursed(w, [GOB1]);
    expect(await w.cast('hex', [GOB2])).toStrictEqual(refused('already_active'));
    w.token(GOB1).hpCurrent = 0;
    expect(await w.cast('hex', [GOB2])).toMatchObject({ ok: true });
  });
});

describe('a ray that does something else', () => {
  const told = (reply: ActReply) => (reply.ok ? reply.cast : undefined);

  test('is of the kind its caster chooses, among those it offers', async () => {
    const kinds = async (spellId: string, damageTypeId: string) => {
      const w = await casting();
      w.roll(12, 9, 5);
      const reply = await w.cast(spellId, [GOB1], { damageTypeId });
      const [line] = rollLinesOf(w.lines());
      return reply.ok ? bodyOf(line as never).damage_type_id : reply.error;
    };
    expect(await kinds('orb', 'cold')).toBe('cold');
    expect(await kinds('orb', 'fire')).toBe('fire');
    expect(await kinds('fire-bolt', 'fire')).toBe('fire');
    expect(await kinds('orb', 'psychic')).toBe('invalid_request');
    expect(await kinds('fire-bolt', 'cold')).toBe('invalid_request');
    expect(await kinds('sacred-flame', 'cold')).toBe('invalid_request');
    expect(await kinds('healing-word', 'cold')).toBe('invalid_request');
  });

  test('adds a die for each that shows its highest, as many as it may', async () => {
    const thrown = async (...faces: number[][]) => {
      const w = await casting();
      w.dice.faces.push(...faces);
      w.roll(12, ...faces.map((each) => each.reduce((sum, face) => sum + face, 0)));
      ok(await w.cast('wild-die', [GOB1]));
      return [w.specs().slice(1), 30 - (w.hp(GOB1) ?? 0)];
    };
    expect(await thrown([7])).toStrictEqual([['1d8'], 7]);
    expect(await thrown([8], [8], [5])).toStrictEqual([['1d8', '1d8', '1d8'], 21]);
    expect(await thrown([8], [8], [8], [8])).toStrictEqual([['1d8', '1d8', '1d8', '1d8'], 30]);
    const w = await casting();
    w.dice.faces.push([8, 8], [8, 8]);
    w.roll(20, 16, 1, 1);
    ok(await w.cast('wild-die', [GOB1]));
    expect(w.specs().slice(1)).toStrictEqual(['2d8', '2d8', '1d8']);
  });

  test('adds one for the highest of a die of two figures', async () => {
    const w = await casting();
    w.dice.faces.push([10], [1]);
    w.roll(12, 10, 1);
    ok(await w.cast('wild-ten', [GOB1]));
    expect(w.specs().slice(1)).toStrictEqual(['1d10', '1d10']);
  });

  test('adds none for the dice of a curse', async () => {
    const w = await casting();
    const mine = w.fighters.fighters.get(ARIA) as Fighter;
    const damage = { dice: '1d6', damageTypeId: 'necrotic' };
    w.fighters.fighters.set(ARIA, { ...mine, curse: { targetIds: [GOB1], damage } });
    w.dice.faces.push([7], [6]);
    w.roll(12, 7, 6);
    ok(await w.cast('wild-die', [GOB1]));
    expect(w.specs().slice(1)).toStrictEqual(['1d8', '1d6']);
  });

  test('stops when the die it adds cannot be rolled', async () => {
    const w = await casting();
    w.dice.faces.push([8]);
    w.roll(12, 8);
    w.dice.failOnRequest(w.dice.requests.length + 3, 'rate_limited');
    expect(await w.cast('wild-die', [GOB1])).toStrictEqual(refused('rate_limited'));
  });

  describe('goes on to another foe', () => {
    /** The orb at the first goblin, with those faces and the others where `places` says. */
    async function orb(faces: number[], places: Record<string, object> = {}) {
      const w = await casting();
      for (const [id, place] of Object.entries(places)) Object.assign(w.token(id), place);
      w.dice.faces.push(faces, [1, 1, 2]);
      w.roll(12, 9, 12, 4, 12, 4);
      return told(await w.cast('orb', [GOB1]))?.attacks?.map(({ targetId }) => targetId);
    }

    test('when two of its dice are equal, and once', async () => {
      expect(await orb([3, 4, 2])).toStrictEqual([GOB1]);
      expect(await orb([3, 3, 2])).toStrictEqual([GOB1, GOB2]);
    });

    test('never when it misses', async () => {
      const w = await casting();
      w.roll(1);
      expect(told(await w.cast('orb', [GOB1]))?.attacks).toMatchObject([{ outcome: 'miss' }]);
    });

    test('that is no copy, and that its caster has in sight', async () => {
      const far = { [GOB2]: { x: 7, y: 4 }, [SHADE]: { x: 7, y: 6 } };
      const near = { ...far, [ORC]: { x: 3, y: 1, copyOf: GOB2 } };
      expect(await orb([3, 3, 2], near)).toStrictEqual([GOB1]);
      const w = await casting();
      for (const [id, place] of Object.entries({ ...far, [ORC]: { x: 3, y: 1 } })) {
        Object.assign(w.token(id), place);
      }
      w.wall({ x: 2, y: 1 }, { x: 3, y: 1 });
      w.dice.faces.push([3, 3, 2]);
      w.roll(12, 9);
      expect(told(await w.cast('orb', [GOB1]))?.attacks).toHaveLength(1);
    });

    test('that is near, on its feet, seen and in sight', async () => {
      const far = { [GOB2]: { x: 7, y: 4 }, [ORC]: { x: 7, y: 5 }, [SHADE]: { x: 7, y: 6 } };
      expect(await orb([3, 3, 2], far)).toStrictEqual([GOB1]);
      expect(await orb([3, 3, 2], { ...far, [ORC]: { x: 4, y: 1 } })).toStrictEqual([GOB1, ORC]);
      expect(await orb([3, 3, 2], { ...far, [ORC]: { x: 4, y: 1, hpCurrent: 0 } })).toStrictEqual([
        GOB1,
      ]);
      expect(await orb([3, 3, 2], { ...far, [SHADE]: { x: 4, y: 1 } })).toStrictEqual([GOB1]);
      const both = { ...far, [ORC]: { x: 4, y: 1 }, [GOB2]: { x: 3, y: 1 } };
      expect(await orb([3, 3, 2], both)).toStrictEqual([GOB1, GOB2]);
      const nearer = { ...far, [ORC]: { x: 3, y: 1 }, [GOB2]: { x: 4, y: 1 } };
      expect(await orb([3, 3, 2], nearer)).toStrictEqual([GOB1, ORC]);
    });
  });

  test('never goes on when its dice say nothing of it', async () => {
    const w = await casting();
    w.dice.faces.push([5, 5]);
    w.roll(12, 10);
    const attacks = told(await w.cast('fire-bolt', [GOB1]))?.attacks;
    expect(attacks).toHaveLength(1);
    expect(attacks?.[0]).not.toHaveProperty('twins');
  });

  test('shatters on whoever is around, friends too, even when it misses', async () => {
    const w = await casting();
    w.roll(1, 7, 1, 1, 20);
    expect(await w.cast('ice-knife', [GOB1])).toMatchObject({
      cast: {
        attacks: [{ targetId: GOB1, outcome: 'miss' }],
        saves: [
          { tokenId: ARIA, outcome: 'failure', damage: 7 },
          { tokenId: GOB1, outcome: 'failure', damage: 7 },
          { tokenId: GOB2, outcome: 'success' },
        ],
      },
    });
    expect([w.hp(GOB1), w.hp(GOB2)]).toStrictEqual([23, 30]);
    expect(w.lines().map(bodyOf)).toContainEqual(
      expect.objectContaining({ what: 'damage', amount: 7 }),
    );
  });

  test('shatters on no copy, nor on who has fallen, and is told of no save without it', async () => {
    const w = await casting();
    w.token(GOB2).hpCurrent = 0;
    Object.assign(w.token(ORC), { x: 3, y: 1, copyOf: GOB1 });
    w.roll(1, 7, 1, 1);
    const saves = told(await w.cast('ice-knife', [GOB1]))?.saves;
    expect(saves?.map(({ tokenId }) => tokenId)).toStrictEqual([ARIA, GOB1]);
    const plain = await casting();
    plain.roll(12, 11);
    expect(await plain.cast('fire-bolt', [GOB1])).not.toHaveProperty('cast.saves');
  });

  test('shatters on nobody behind a wall, and stops when its dice cannot be rolled', async () => {
    const w = await casting();
    w.wall({ x: 2, y: 1 }, { x: 3, y: 1 });
    w.roll(12, 5, 7, 1, 1);
    const saves = told(await w.cast('ice-knife', [GOB1]))?.saves;
    expect(saves?.map(({ tokenId }) => tokenId)).toStrictEqual([ARIA, GOB1]);
    const stuck = await casting();
    stuck.roll(12, 5);
    stuck.dice.failOnRequest(stuck.dice.requests.length + 3, 'rate_limited');
    expect(await stuck.cast('ice-knife', [GOB1])).toStrictEqual(refused('rate_limited'));
    expect(stuck.hp(GOB1)).toBe(30);
  });
});

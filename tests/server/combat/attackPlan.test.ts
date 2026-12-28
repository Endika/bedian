import { describe, expect, test } from 'vitest';
import { type FighterAttack, hitMark, lastMeleeHit } from '../../../src/server/combat/ports';
import { openMap } from '../../domain/board/moveFixtures';
import { aria, bodyOf, fight, goblin, ok, refused, rollLinesOf } from './fight';
import { ANA, ARIA, BRAN, GM, GOB1, GOB2, ORC, SHADE } from './world';

const garras = { kind: 'attack', targetId: ARIA, source: { entry: 'Garras' } };

describe('how far an attack reaches', () => {
  test('is as far as the long range of the weapon, to the foot', async () => {
    const w = await fight();
    w.boards.board.map = { ...openMap(200, 8), fog: false };
    w.roll(12, 1, 12, 1);
    w.token(ORC).x = 1 + 120;
    ok(await w.swing(ANA, ORC, { weaponId: 'longbow' }));
    w.fresh();
    w.token(ORC).x = 1 + 121;
    expect(await w.swing(ANA, ORC, { weaponId: 'longbow' })).toStrictEqual(refused('out_of_range'));
  });
});

describe('what changes the roll to hit', () => {
  test('is a level of exhaustion, which takes 2 off the bonus', async () => {
    const w = await fight();
    w.token(ARIA).exhaustion = 1;
    w.roll(12, 3);
    ok(await w.swing(ANA, GOB1));
    expect(w.requests()[0]?.spec).toBe('1d20+3');
  });

  test('is a 1 that the attacker rolls again when it may', async () => {
    const w = await fight();
    w.fighters.fighters.set(ARIA, { ...aria, rerollsOnes: true });
    w.roll(1, 15, 4);
    expect(await w.swing(ANA, GOB1)).toMatchObject({
      attack: { natural: 15, outcome: 'hit' },
    });
  });

  test('is a target that dodges, which is attacked with disadvantage', async () => {
    const w = await fight();
    w.row(GOB1).dodging = true;
    w.roll(12, 12, 3);
    ok(await w.swing(ANA, GOB1));
    expect(w.requests()[0]?.spec).toBe('2d20kl1+5');
  });
});

describe('the damage of an attack', () => {
  test('is never below nothing, however low the dice and the modifier', async () => {
    const w = await fight();
    w.roll(12, 2);
    const custom = { custom: { bonus: 7, damage: '1d4-9', damageTypeId: 'fire', range: 'melee' } };
    expect(await w.swing(GM, GOB1, custom)).toMatchObject({ attack: { damage: 0 } });
    expect(w.token(GOB1).hpCurrent).toBe(30);
  });

  test('against a type of creature is for that type only', async () => {
    const w = await fight();
    const slayer = {
      source: 'weapon' as const,
      id: 'slayer',
      name: 'Colmillo',
      bonus: 5,
      reachFeet: 5,
      normalFeet: null,
      longFeet: null,
      damage: [
        { dice: '1', damageTypeId: 'slashing' },
        { dice: '4', damageTypeId: 'slashing', against: 'dragon' },
      ],
    };
    w.fighters.fighters.set(ARIA, { ...aria, attacks: [slayer] });
    w.fighters.fighters.set(GOB1, { ...goblin, creatureTypeId: 'dragon' });
    w.roll(12, 12);
    const swing = () => w.swing(ANA, GOB1, { weaponId: 'slayer' });
    expect(await swing()).toMatchObject({ attack: { damage: 5 } });
    w.fighters.fighters.set(GOB1, { ...goblin, creatureTypeId: 'humanoid' });
    expect(await swing()).toMatchObject({ attack: { damage: 1 } });
  });

  test('keeps a stable character stable when the temporary hit points take it all', async () => {
    const w = await fight();
    Object.assign(w.token(BRAN), {
      hpCurrent: 0,
      deathSaves: { successes: 0, failures: 0, stable: true },
    });
    w.fighters.fighters.set(BRAN, { ...aria, armorClass: 10, temporaryHitPoints: 5 });
    w.roll(12, 1);
    ok(await w.swing(ANA, BRAN));
    expect(w.token(BRAN)).toMatchObject({
      hpCurrent: 0,
      deathSaves: { stable: true },
    });
    expect(w.combats.temporaries.get('ch-bran')).toBe(1);
  });
});

describe('the Sneak Attack of a rogue', () => {
  const rapier = { ...(aria.attacks?.[0] as FighterAttack), sneaky: true };
  const rogue = { ...aria, attacks: [rapier], sneakAttack: '2d6' };
  const hunt = async (over: object = {}) => {
    const w = await fight();
    w.fighters.fighters.set(ARIA, { ...rogue, ...over });
    // Nobody else beside the goblin, until a test puts them there.
    Object.assign(w.token(BRAN), { x: 20, y: 5 });
    return w;
  };
  type Hunt = Awaited<ReturnType<typeof hunt>>;
  const beside = (w: Hunt) =>
    Object.assign(w.token(BRAN), { x: w.token(GOB1).x, y: w.token(GOB1).y + 1 });
  const dice = (w: Hunt) => w.requests().map(({ spec }) => spec);

  test('adds its dice with an ally beside the target, once in the turn', async () => {
    const w = await hunt();
    beside(w);
    w.roll(12, 3, 5, 12, 3);
    ok(await w.swing(ANA, GOB1));
    expect(dice(w)).toStrictEqual(['1d20+5', '1d8+3', '2d6']);
    expect(w.token(GOB1).hpCurrent).toBe(30 - 6 - 5);
    expect(w.row(ARIA).marks).toStrictEqual(['sneak-attack', hitMark(GOB1), 'melee']);
    ok(await w.swing(ANA, GOB1));
    expect(dice(w)).toHaveLength(5);
  });

  test('is doubled by a critical hit', async () => {
    const w = await hunt();
    beside(w);
    w.roll(20, 3, 5);
    ok(await w.swing(ANA, GOB1));
    expect(dice(w)[2]).toBe('4d6');
  });

  test('needs no ally with advantage, and is not made with disadvantage whoever is there', async () => {
    const w = await hunt();
    w.token(GOB1).conditions = ['restrained'];
    w.roll(12, 3, 5);
    ok(await w.swing(ANA, GOB1));
    expect(dice(w)).toStrictEqual(['2d20kh1+5', '1d8+3', '2d6']);
    const other = await hunt();
    beside(other);
    other.token(ARIA).conditions = ['poisoned'];
    other.roll(12, 3);
    ok(await other.swing(ANA, GOB1));
    expect(dice(other)).toStrictEqual(['2d20kl1+5', '1d8+3']);
  });

  test('is not made alone, by an ally who cannot act, with another weapon, nor by another class', async () => {
    const alone = await hunt();
    const helpless = await hunt();
    beside(helpless);
    helpless.token(BRAN).conditions = ['incapacitated'];
    const clumsy = await hunt({ attacks: [{ ...rapier, sneaky: false }] });
    beside(clumsy);
    const fighter = await hunt({ sneakAttack: undefined });
    beside(fighter);
    for (const w of [alone, helpless, clumsy, fighter]) {
      w.roll(12, 3);
      ok(await w.swing(ANA, GOB1));
      expect(dice(w)).toStrictEqual(['1d20+5', '1d8+3']);
      expect(w.row(ARIA).marks).toStrictEqual([hitMark(GOB1), 'melee']);
    }
  });

  test('is kept for later when the attack misses, and made again in the turn of another', async () => {
    const w = await hunt();
    beside(w);
    w.roll(2);
    ok(await w.swing(ANA, GOB1));
    expect(w.row(ARIA).marks).toStrictEqual([]);
    w.row(ARIA).marks = ['sneak-attack'];
    w.roll(12, 3, 5);
    ok(await w.swing(ANA, GOB1, { weaponId: 'longsword' }, { economy: 'reaction' }));
    expect(dice(w)).toContain('2d6');
    expect(w.row(ARIA).marks).toStrictEqual(['sneak-attack']);
  });
});

describe('who acts', () => {
  test('is not a player for a creature of theirs that the group is not shown', async () => {
    const w = await fight();
    w.passTo(GOB1);
    Object.assign(w.token(GOB1), { ownerId: ANA, hidden: true });
    expect(await w.act(ANA, garras, { tokenId: GOB1 })).toStrictEqual(refused('not_your_turn'));
    expect(w.requests()).toHaveLength(0);
    w.token(GOB1).hidden = false;
    w.roll(12, 3);
    ok(await w.act(ANA, garras, { tokenId: GOB1 }));
  });
});

describe('a board that keeps moving', () => {
  test('is worked out a second time and no more, however soon it moves again', async () => {
    const w = await fight();
    w.roll(12, 3);
    const bump = () => {
      w.boards.board.version += 1;
    };
    w.combats.beforeApply(() => {
      bump();
      w.combats.beforeApply(bump);
    });
    expect(await w.swing(ANA, GOB1)).toStrictEqual(refused('conflict'));
    expect(w.token(GOB1).hpCurrent).toBe(30);
  });
});

describe('what an attacker in disguise gives away', () => {
  test('is not the name of the attack, which the group is not told though it sees the creature', async () => {
    const w = await fight();
    w.passTo(GOB1);
    w.token(GOB1).cover = { label: 'Mercader', side: 'neutral', portrait: null };
    w.roll(15, 3);
    ok(await w.act(GM, garras, { tokenId: GOB1 }));
    const [gm, all] = rollLinesOf(w.lines());
    expect(bodyOf(gm as never)).toMatchObject({ label: 'Garras', who: { name: 'Goblin' } });
    expect(bodyOf(all as never)).toMatchObject({ who: { name: 'Mercader' } });
    expect(bodyOf(all as never)).not.toHaveProperty('label');
    expect(w.requests()[0]?.purpose).toBe('Ataque de Mercader');
  });
});

const written = (w: Awaited<ReturnType<typeof fight>>) => {
  const seen: { tokens: unknown; sheets: unknown }[] = [];
  const real = w.combats.apply;
  w.combats.apply = async (input) => {
    seen.push({ tokens: input.tokens, sheets: input.sheets });
    return real(input);
  };
  return seen;
};

describe('the attack that is chosen', () => {
  test('is none for a creature whose sheet has no attacks at all', async () => {
    const w = await fight();
    w.fighters.fighters.delete(ARIA);
    expect(await w.swing(ANA, GOB1)).toStrictEqual(refused('unknown_attack'));
    expect(await w.swing(ANA, GOB1, { entry: 'Garras' })).toStrictEqual(refused('unknown_attack'));
  });

  test('is a custom one that is rolled with the dice and the type it was given', async () => {
    const w = await fight();
    w.roll(12, 3);
    const custom = { custom: { bonus: 7, damage: '2d6', damageTypeId: 'fire', range: 'ranged' } };
    ok(await w.swing(GM, GOB1, custom));
    expect(w.requests().map(({ spec }) => spec)).toStrictEqual(['2d20kl1+7', '2d6']);
    const [gm] = rollLinesOf(w.lines());
    expect(bodyOf(gm as never)).toMatchObject({
      label: 'Ataque',
      range: 'ranged',
      damage: { spec: '2d6', damage_type_id: 'fire' },
    });
  });

  test('reaches nowhere when it has neither a reach nor a range', async () => {
    const w = await fight();
    w.fighters.fighters.set(ARIA, {
      ...aria,
      attacks: [{ ...aria.attacks?.[0], reachFeet: null } as never],
    });
    Object.assign(w.token(GOB1), { x: 1, y: 1 });
    expect(await w.swing(ANA, GOB1)).toStrictEqual(refused('out_of_range'));
  });
});

describe('what a ranged attack is rolled with', () => {
  test('is a disadvantage when a hostile creature that can act is next to the attacker', async () => {
    const w = await fight();
    Object.assign(w.token(ORC), { x: 1 + 10 });
    w.roll(12, 1, 12, 1, 12, 1);
    ok(await w.swing(ANA, ORC, { weaponId: 'longbow' }));
    expect(w.requests()[0]?.spec).toBe('2d20kl1+4');
    w.fresh();
    w.token(GOB1).conditions = ['incapacitated'];
    ok(await w.swing(ANA, ORC, { weaponId: 'longbow' }));
    expect(w.requests()[2]?.spec).toBe('1d20+4');
  });
});

describe('who the target is rolled as', () => {
  test('dodging only when it is the target that dodges', async () => {
    const w = await fight();
    for (const id of [ARIA, BRAN, GOB2, ORC]) w.row(id).dodging = true;
    w.roll(12, 1);
    ok(await w.swing(ANA, GOB1));
    expect(w.requests()[0]?.spec).toBe('1d20+5');
  });

  test('not dodging when it is not in the combat at all', async () => {
    const w = await fight();
    Object.assign(w.token(SHADE), { x: 2, y: 2 });
    w.roll(12, 1);
    ok(await w.swing(GM, SHADE));
    expect(w.requests()[0]?.spec).toBe('1d20+5');
  });
});

describe('the words of the rolls', () => {
  test('name the attacker the group sees, and nobody when it does not', async () => {
    const seen = await fight();
    seen.roll(12, 3);
    ok(await seen.swing(ANA, GOB1));
    expect(seen.requests().map(({ purpose, visibility }) => [purpose, visibility])).toStrictEqual([
      ['Ataque de Aria', 'public'],
      ['Daño de Aria', 'public'],
    ]);
    const hidden = await fight();
    hidden.passTo(GOB1);
    hidden.token(GOB1).hidden = true;
    hidden.roll(15, 3);
    ok(await hidden.act(GM, garras, { tokenId: GOB1 }));
    expect(hidden.requests().map(({ purpose, visibility }) => [purpose, visibility])).toStrictEqual(
      [
        ['Ataque', 'gm'],
        ['Daño', 'gm'],
      ],
    );
  });
});

describe('what is written of an attack', () => {
  test('is the creature that made it, as the person who asked for it', async () => {
    const w = await fight();
    w.roll(12, 3);
    ok(await w.swing(ANA, GOB1));
    expect(w.lines().every(({ actor }) => actor.kind === 'person')).toBe(true);
    expect(w.lines()[0]?.actor).toStrictEqual({ kind: 'person', userId: ANA });
  });

  test('names who attacked and whom, and the armour class of a friend to the group', async () => {
    const w = await fight();
    w.token(BRAN).x = 2;
    w.token(BRAN).y = 2;
    w.fighters.fighters.set(BRAN, { ...aria, armorClass: 15 });
    w.roll(12, 3);
    ok(await w.swing(ANA, BRAN));
    const [line] = rollLinesOf(w.lines());
    expect(line).toMatchObject({ visibility: 'all' });
    expect(bodyOf(line as never)).toMatchObject({
      who: { token_id: ARIA, name: 'Aria' },
      target: { token_id: BRAN, name: 'Bran' },
      against: 15,
    });
  });

  test('says who brought a creature down, to the group that sees the one and not the other', async () => {
    const w = await fight();
    Object.assign(w.token(SHADE), { x: 2, y: 2, hpCurrent: 3 });
    w.roll(12, 3);
    ok(await w.swing(GM, SHADE));
    const fall = w.lines().filter(({ body }) => bodyOf({ body }).what === 'down');
    expect(fall.map(({ visibility }) => visibility)).toStrictEqual(['gm', 'all']);
    expect(bodyOf(fall[0] as never)).toMatchObject({
      who: { name: 'Sombra' },
      by: { token_id: ARIA },
    });
    expect(bodyOf(fall[1] as never)).toMatchObject({ who: null, by: { token_id: ARIA } });
  });

  test('is a fall that a creature the group does not see makes of one it does, for both', async () => {
    const w = await fight();
    w.passTo(GOB1);
    Object.assign(w.token(GOB1), { hidden: true });
    w.token(ARIA).hpCurrent = 3;
    w.roll(15, 3);
    ok(await w.act(GM, garras, { tokenId: GOB1 }));
    const fall = w.lines().filter(({ body }) => bodyOf({ body }).what === 'dying');
    expect(fall.map(({ visibility }) => visibility)).toStrictEqual(['gm', 'all']);
    expect(bodyOf(fall[1] as never)).toMatchObject({ who: { name: 'Aria' }, by: null });
  });

  test('is the change to the target and nothing for a sheet that is not there', async () => {
    const w = await fight();
    const seen = written(w);
    w.roll(12, 3);
    ok(await w.swing(ANA, GOB1));
    expect(seen).toStrictEqual([
      { tokens: [{ id: GOB1, hpCurrent: 24, blows: [expect.any(Number)] }], sheets: [] },
    ]);
  });
});

describe('who an attack is told about to the rules', () => {
  test('is the attacker and the target, and the creature a copy copies', async () => {
    const w = await fight();
    const asked: string[][] = [];
    const real = w.fighters.of;
    w.fighters.of = async (profileId, tokens) => {
      asked.push(tokens.map(({ id }) => id));
      return real(profileId, tokens);
    };
    w.roll(12, 3);
    ok(await w.swing(ANA, GOB1));
    Object.assign(w.token(GOB2), { copyOf: GOB1, hpCurrent: null, x: 2, y: 2 });
    w.fresh();
    w.roll(12);
    ok(await w.swing(ANA, GOB2));
    Object.assign(w.token(GOB2), { copyOf: 'a0000000-0000-4000-8000-0000000000ff' });
    w.fresh();
    w.roll(12);
    expect(await w.swing(ANA, GOB2)).toMatchObject({ attack: { outcome: null } });
    expect(asked).toStrictEqual([
      [ARIA, GOB1],
      [ARIA, GOB2, GOB1],
      [ARIA, GOB2],
    ]);
  });
});

test('a player who hits a copy of one of the party is told neither the result nor the armour class', async () => {
  const w = await fight();
  Object.assign(w.token(GOB2), { copyOf: BRAN, side: 'party', hpCurrent: null, x: 2, y: 2 });
  w.fighters.fighters.set(BRAN, { ...aria, armorClass: 15 });
  w.roll(19);
  const reply = await w.swing(ANA, GOB2);
  expect(reply).toMatchObject({ attack: { outcome: null } });
  expect(reply).not.toHaveProperty('attack.against');
});

describe('a request that finds the board moved and then the key used', () => {
  test('is said to be replayed, though the first try was the one that was stale', async () => {
    const w = await fight();
    w.roll(12, 3);
    let calls = 0;
    const real = w.combats.apply;
    w.combats.apply = async (input) => {
      calls += 1;
      if (calls === 1) w.boards.board.version += 1;
      else w.combats.keys.push(input.requestKey);
      return real(input);
    };
    expect(await w.swing(ANA, GOB1)).toMatchObject({ ok: true, replayed: true });
    expect(calls).toBe(2);
  });
});

describe('the type of damage an attack tells', () => {
  test('is written when it misses, which tells no damage', async () => {
    const w = await fight();
    w.roll(2, 1);
    ok(await w.swing(ANA, GOB1));
    const [line] = rollLinesOf(w.lines());
    expect(bodyOf(line as never)).toMatchObject({ outcome: 'miss', damage_type_id: 'slashing' });
    expect(bodyOf(line as never)).not.toHaveProperty('damage');
  });

  test('is not written by an attack that does no damage, nor told of an attacker that is not seen', async () => {
    const none = await fight();
    none.passTo(GOB1);
    none.roll(15);
    ok(await none.act(GM, { ...garras, source: { entry: 'Presa' } }, { tokenId: GOB1 }));
    expect(bodyOf(rollLinesOf(none.lines())[0] as never)).not.toHaveProperty('damage_type_id');
    const hidden = await fight();
    hidden.token(GOB1).hidden = true;
    hidden.passTo(GOB1);
    hidden.roll(2);
    ok(await hidden.act(GM, garras, { tokenId: GOB1 }));
    const [gm, all] = rollLinesOf(hidden.lines());
    expect(bodyOf(gm as never)).toMatchObject({ damage_type_id: 'slashing' });
    expect(bodyOf(all as never)).not.toHaveProperty('damage_type_id');
  });
});

describe('the mark of a blow', () => {
  test.each([
    ['longsword', [12, 3], GOB1, [hitMark(GOB1), 'melee']],
    ['longsword', [20, 3], GOB1, [hitMark(GOB1), 'melee', 'crit']],
    ['longsword', [2], GOB1, []],
    ['longbow', [20, 3], ORC, []],
  ] as const)('with a %s and %j', async (weaponId, dice, target, marks) => {
    const w = await fight();
    if (target === ORC) Object.assign(w.token(ORC), { x: 8, y: 1 });
    w.roll(...dice);
    ok(await w.swing(ANA, target, { weaponId }));
    expect(w.row(ARIA).marks).toStrictEqual(marks);
  });

  test('is left at range only for a feature that may add to it', async () => {
    const shot = async (...blows: (object | undefined)[]) => {
      const w = await fight();
      Object.assign(w.token(ORC), { x: 8, y: 1 });
      const features = blows.map((blow, index) => ({
        id: `f${index}`,
        economy: 'none',
        max: null,
        spent: 0,
        ...(blow && { blow }),
      }));
      w.fighters.fighters.set(ARIA, { ...aria, features } as never);
      w.roll(20, 3);
      ok(await w.swing(ANA, ORC, { weaponId: 'longbow' }));
      return w.row(ARIA).marks;
    };
    const blow = { damage: null, conditionId: 'prone' };
    expect(await shot(undefined, blow)).toStrictEqual([hitMark(ORC)]);
    expect(await shot(undefined)).toStrictEqual([]);
  });

  test('is of no blow when none landed', () => {
    expect(lastMeleeHit({ marks: ['melee'] })).toBeNull();
  });

  test('is not left by what somebody makes up', async () => {
    const w = await fight();
    w.roll(12, 3);
    const custom = { bonus: 5, damage: '1d8', damageTypeId: 'fire', range: 'melee' as const };
    ok(await w.swing(GM, GOB1, { custom }));
    expect(w.row(ARIA).marks).toStrictEqual([]);
  });
});

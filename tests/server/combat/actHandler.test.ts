import { describe, expect, test } from 'vitest';
import type { Fighter, FighterAttack } from '../../../src/server/combat/ports';
import { openMap, withEdge } from '../../domain/board/moveFixtures';
import { ANA, ARIA, BEN, BRAN, CAMPAIGN, GM, GOB1, GOB2, KEY, ORC, SHADE, world } from './world';

const ATTACK_KEY = 'f0000000-0000-4000-8000-000000000001';
const NATURALS = [20, 10, 15, 5];

const sword: FighterAttack = {
  source: 'weapon',
  id: 'longsword',
  name: 'Espada larga',
  bonus: 5,
  reachFeet: 5,
  normalFeet: null,
  longFeet: null,
  damage: [{ dice: '1d8+3', damageTypeId: 'slashing' }],
};
const bow: FighterAttack = {
  source: 'weapon',
  id: 'longbow',
  name: 'Arco largo',
  bonus: 4,
  reachFeet: null,
  normalFeet: 150,
  longFeet: 600,
  damage: [{ dice: '1d8+2', damageTypeId: 'piercing' }],
};
const dagger: FighterAttack = {
  source: 'weapon',
  id: 'dagger',
  name: 'Daga',
  bonus: 4,
  reachFeet: 5,
  normalFeet: 20,
  longFeet: 60,
  damage: [{ dice: '1d4+2', damageTypeId: 'piercing' }],
};
const claws: FighterAttack = {
  source: 'entry',
  id: 'Garras',
  name: 'Garras',
  bonus: 4,
  reachFeet: 5,
  normalFeet: null,
  longFeet: null,
  damage: [{ dice: '1d6+2', damageTypeId: 'slashing' }],
};
const flames: FighterAttack = {
  ...claws,
  id: 'Llamas',
  name: 'Llamas',
  damage: [
    { dice: '1d6', damageTypeId: 'slashing' },
    { dice: '2d4', damageTypeId: 'fire' },
  ],
};
const sting: FighterAttack = {
  ...claws,
  id: 'Aguijón',
  name: 'Aguijón',
  damage: [{ dice: '1', damageTypeId: 'piercing' }],
};
const grab: FighterAttack = { ...claws, id: 'Presa', name: 'Presa', damage: [] };

const aria: Fighter = {
  initiativeModifier: 0,
  attacksPerAction: 2,
  armorClass: 16,
  temporaryHitPoints: 0,
  attacks: [sword, bow, dagger],
};
const goblin: Fighter = {
  initiativeModifier: 0,
  attacksPerAction: 1,
  armorClass: 13,
  attacks: [claws, flames, sting, grab],
};

/**
 * Aria (Ana's, position 1) with a sword, a bow and a dagger, two goblins by her side, Bran (Ben's) behind her and an
 * orc far off. The naturals the test pushes are the ones after the four of initiative.
 */
async function fight(options: { extra?: string[] } = {}) {
  const w = world({ naturals: [...NATURALS] });
  for (const [id, x, y] of [
    [ARIA, 1, 1],
    [BRAN, 0, 1],
    [GOB1, 2, 1],
    [GOB2, 3, 1],
    [ORC, 7, 1],
    [SHADE, 4, 1],
  ] as const) {
    Object.assign(w.token(id), { x, y });
  }
  w.boards.board.map = { ...openMap(40, 8), fog: false };
  w.fighters.fighters.set(ARIA, aria);
  w.fighters.fighters.set(GOB1, goblin);
  w.fighters.fighters.set(GOB2, goblin);
  w.fighters.fighters.set(ORC, { ...goblin, armorClass: 15 });
  w.fighters.fighters.set(SHADE, { ...goblin, armorClass: 12 });
  const started = await w.start(GM, {
    campaignId: CAMPAIGN,
    requestKey: KEY,
    tokenIds: [ARIA, BRAN, GOB1, GOB2, ORC, ...(options.extra ?? [])],
  });
  expect(started.ok).toBe(true);
  for (const id of [GOB1, GOB2, ORC, SHADE])
    Object.assign(w.token(id), { hpCurrent: 30, hpMax: 30 });
  const before = w.combats.events.length;
  const asked = w.dice.requests.length;
  let count = 0;
  const nextKey = () => {
    count += 1;
    return `f0000000-0000-4000-8000-${String(count).padStart(12, '0')}`;
  };
  const act = (user: string, what: object, over: { key?: string; tokenId?: string } = {}) =>
    w.act(user, {
      campaignId: CAMPAIGN,
      requestKey: over.key ?? nextKey(),
      tokenId: over.tokenId ?? ARIA,
      act: what,
    });
  const swing = (
    user: string,
    targetId: string,
    source: object = { weaponId: 'longsword' },
    extra: object = {},
    over: { key?: string; tokenId?: string } = {},
  ) => act(user, { kind: 'attack', targetId, source, ...extra }, over);
  /** The rolls asked for since the combat began. */
  const requests = () => w.dice.requests.slice(asked);
  const lines = () => w.combats.events.slice(before);
  const row = (tokenId: string) =>
    w.combats.combat?.combatants.find((one) => one.tokenId === tokenId) as NonNullable<
      typeof w.combats.combat
    >['combatants'][number];
  const fresh = () => Object.assign(row(ARIA), { attacksMade: 0, actionUsed: false });
  const passTo = (tokenId: string) =>
    Object.assign(w.combats.combat as object, { position: row(tokenId).position });
  const roll = (...naturals: number[]) => w.dice.naturals.push(...naturals);
  return { ...w, act, swing, requests, lines, row, roll, passTo, fresh, nextKey };
}

const ok = (reply: { ok: boolean }) => expect(reply).toMatchObject({ ok: true });
const refused = (error: string) => ({ ok: false, error });

describe('the first refusals', () => {
  test('are a body that is not one, a stranger, no combat and rules the server does not play', async () => {
    const w = world();
    expect(await w.act(GM, { campaignId: 'no' })).toStrictEqual(refused('invalid_request'));
    const body = {
      campaignId: CAMPAIGN,
      requestKey: ATTACK_KEY,
      tokenId: ARIA,
      act: { kind: 'attack', targetId: GOB1, source: { entry: 'x' } },
    };
    expect(await w.act('stranger', body)).toStrictEqual(refused('campaign_not_found'));
    expect(await w.act(GM, body)).toStrictEqual(refused('no_combat'));
    w.combats.campaignOf = async () => null;
    expect(await w.act(GM, body)).toStrictEqual(refused('campaign_not_found'));
    const odd = await fight();
    odd.combats.campaign.profileId = 'house';
    expect(await odd.swing(GM, GOB1)).toStrictEqual(refused('unavailable'));
  });
});

describe('who may act', () => {
  test('is the owner of the creature of the slot, or the game master', async () => {
    const w = await fight();
    w.roll(12, 1, 12, 4);
    expect(await w.swing(BEN, GOB1)).toStrictEqual(refused('not_your_turn'));
    expect(await w.swing('stranger', GOB1)).toStrictEqual(refused('campaign_not_found'));
    expect(w.requests()).toHaveLength(0);
    ok(await w.swing(ANA, GOB1));
    ok(await w.swing(GM, GOB1));
  });

  test('is told only that it is not their turn by a player who names another creature or one that is not there', async () => {
    const w = await fight();
    for (const tokenId of [BRAN, GOB2, SHADE, 'a0000000-0000-4000-8000-0000000000ff']) {
      expect(await w.swing(ANA, GOB1, { weaponId: 'longsword' }, {}, { tokenId })).toStrictEqual(
        refused('not_your_turn'),
      );
    }
  });

  test('is a creature of the slot for the game master, who is told of one that is not there', async () => {
    const w = await fight();
    const entry = { entry: 'Garras' };
    expect(await w.swing(GM, ARIA, entry, {}, { tokenId: BRAN })).toStrictEqual(
      refused('not_your_turn'),
    );
    expect(
      await w.swing(GM, ARIA, entry, {}, { tokenId: 'a0000000-0000-4000-8000-0000000000ff' }),
    ).toStrictEqual(refused('token_not_found'));
  });

  test('is not a creature that cannot act, whoever asks, nor one that is down', async () => {
    for (const condition of ['incapacitated', 'stunned', 'paralyzed', 'unconscious', 'petrified']) {
      const w = await fight();
      w.token(ARIA).conditions = [condition];
      expect(await w.swing(ANA, GOB1)).toStrictEqual(refused('cannot_act'));
    }
    const down = await fight();
    down.token(ARIA).hpCurrent = 0;
    expect(await down.swing(GM, GOB1)).toStrictEqual(refused('cannot_act'));
  });
});

describe('the attack to make', () => {
  test('is a weapon of the sheet, an entry of the stat block, or a custom one for the game master', async () => {
    const w = await fight();
    expect(await w.swing(ANA, GOB1, { weaponId: 'spear' })).toStrictEqual(
      refused('unknown_attack'),
    );
    expect(await w.swing(ANA, GOB1, { entry: 'Garras' })).toStrictEqual(refused('unknown_attack'));
    expect(await w.swing(ANA, GOB1, { entry: 'longsword' })).toStrictEqual(
      refused('unknown_attack'),
    );
    const custom = { custom: { bonus: 7, damage: '2d6', damageTypeId: 'fire', range: 'melee' } };
    expect(await w.swing(ANA, GOB1, custom)).toStrictEqual(refused('forbidden'));
    expect(w.requests()).toHaveLength(0);
    w.roll(15, 3);
    expect(await w.swing(GM, GOB1, custom)).toMatchObject({ ok: true, attack: { total: 22 } });
    expect(w.requests()[0]?.spec).toBe('1d20+7');
  });

  test('is an entry of the stat block for a creature, by its name only', async () => {
    const w = await fight();
    w.passTo(GOB1);
    w.roll(10, 3);
    const body = { kind: 'attack', targetId: ARIA, source: { entry: 'Garras' } };
    expect(await w.act(GM, body, { tokenId: GOB1 })).toMatchObject({ ok: true });
    expect(w.requests()[0]?.spec).toBe('1d20+4');
    expect(
      await w.act(GM, { ...body, source: { weaponId: 'garras' } }, { tokenId: GOB1 }),
    ).toStrictEqual(refused('unknown_attack'));
  });

  test('is a custom attack, which reaches 5 feet in melee and as far as the map does at range', async () => {
    const w = await fight();
    const custom = (range: string) => ({
      custom: { bonus: 0, damage: '1d4', damageTypeId: 'fire', range },
    });
    w.roll(10);
    expect(await w.swing(GM, ORC, custom('melee'))).toStrictEqual(refused('out_of_range'));
    expect(await w.swing(GM, ORC, custom('ranged'))).toMatchObject({ ok: true });
  });
});

describe('the target', () => {
  test('is a creature the player is shown, and any creature for the game master', async () => {
    const w = await fight();
    const missing = 'a0000000-0000-4000-8000-0000000000ff';
    expect(await w.swing(ANA, missing)).toStrictEqual(refused('target_not_found'));
    w.token(SHADE).hidden = true;
    w.token(SHADE).x = 2;
    w.token(SHADE).y = 2;
    expect(await w.swing(ANA, SHADE)).toStrictEqual(refused('target_not_found'));
    expect(await w.swing(GM, missing)).toStrictEqual(refused('target_not_found'));
    w.roll(12, 1);
    expect(await w.swing(GM, SHADE)).toMatchObject({ ok: true });
    w.token(GOB1).visibleToParty = false;
    expect(await w.swing(ANA, GOB1)).toStrictEqual(refused('target_not_found'));
  });

  test('says the same of a creature that is hidden and of one that is not there, and rolls nothing', async () => {
    const w = await fight();
    w.token(SHADE).hidden = true;
    const hidden = await w.swing(ANA, SHADE);
    const absent = await w.swing(ANA, 'a0000000-0000-4000-8000-0000000000ff');
    expect(hidden).toStrictEqual(absent);
    expect(w.requests()).toHaveLength(0);
  });

  test('is not oneself, a creature that is down, or one that is dead', async () => {
    const w = await fight();
    expect(await w.swing(ANA, ARIA)).toStrictEqual(refused('invalid_target'));
    w.token(GOB1).hpCurrent = 0;
    expect(await w.swing(ANA, GOB1)).toStrictEqual(refused('invalid_target'));
    Object.assign(w.token(BRAN), {
      hpCurrent: 0,
      deathSaves: { successes: 0, failures: 3, stable: false },
    });
    expect(await w.swing(GM, BRAN)).toStrictEqual(refused('invalid_target'));
    expect(w.requests()).toHaveLength(0);
  });
});

describe('reach, range and sight', () => {
  test('is the reach of a melee attack, diagonals as near as a straight line', async () => {
    const w = await fight();
    w.roll(12, 1, 12, 4);
    Object.assign(w.token(GOB1), { x: 2, y: 2 });
    ok(await w.swing(ANA, GOB1));
    w.fresh();
    expect(await w.swing(ANA, GOB2)).toStrictEqual(refused('out_of_range'));
  });

  test('is measured from the nearest cell of a large creature', async () => {
    const w = await fight();
    w.roll(12, 1);
    Object.assign(w.token(GOB1), { x: 2, y: 2, size: 2, category: 'large' });
    Object.assign(w.token(ARIA), { x: 1, y: 4 });
    expect(await w.swing(ANA, GOB1)).toMatchObject({ ok: true });
  });

  test('is the normal range of a ranged attack, then the long one at a disadvantage, and no further', async () => {
    const w = await fight();
    w.roll(12, 1, 12, 4);
    Object.assign(w.token(GOB1), { x: 1, y: 6 });
    w.token(ORC).x = 1 + 30;
    ok(await w.swing(ANA, ORC, { weaponId: 'longbow' }));
    expect(w.requests().at(0)?.spec).toBe('1d20+4');
    w.fresh();
    w.token(ORC).x = 1 + 31;
    ok(await w.swing(ANA, ORC, { weaponId: 'longbow' }));
    expect(w.requests().find(({ spec }) => spec.startsWith('2d20kl1'))?.spec).toBe('2d20kl1+4');
    w.fresh();
    w.token(ORC).x = 1 + 121;
    w.boards.board.map = { ...openMap(200, 8), fog: false };
    expect(await w.swing(ANA, ORC, { weaponId: 'longbow' })).toStrictEqual(refused('out_of_range'));
  });

  test('is a thrown weapon at the range it is thrown, and as a melee one next to the target', async () => {
    const w = await fight();
    w.roll(12, 1, 12, 4);
    Object.assign(w.token(GOB1), { x: 1, y: 6 });
    w.token(ORC).x = 1 + 4;
    ok(await w.swing(ANA, ORC, { weaponId: 'dagger' }));
    expect(w.requests().at(0)?.spec).toBe('1d20+4');
    w.token(ORC).x = 1 + 8;
    w.fresh();
    ok(await w.swing(ANA, ORC, { weaponId: 'dagger' }));
    expect(w.requests().find(({ spec }) => spec.startsWith('2d20kl1'))).toBeDefined();
  });

  test('is cut off by a wall or a closed door, but not by a window or an open door', async () => {
    const w = await fight();
    const across = (kind: object) => ({
      ...withEdge(openMap(40, 8), { x: 1, y: 1 }, { x: 2, y: 1 }, kind as never),
      fog: false,
    });
    for (const kind of [
      { kind: 'wall' },
      { kind: 'door', state: 'closed' },
      { kind: 'door', state: 'locked' },
    ]) {
      w.boards.board.map = across(kind);
      expect(await w.swing(ANA, GOB1)).toStrictEqual(refused('no_line_of_sight'));
      expect(await w.swing(GM, GOB1)).toStrictEqual(refused('no_line_of_sight'));
    }
    expect(w.requests()).toHaveLength(0);
    for (const kind of [{ kind: 'window' }, { kind: 'door', state: 'open' }]) {
      w.boards.board.map = across(kind);
      w.roll(12, 1);
      ok(await w.swing(GM, GOB1));
      w.fresh();
    }
  });
});

describe('the economy of a turn', () => {
  test('allows the attacks of the action, then nothing', async () => {
    const w = await fight();
    w.roll(12, 1, 12, 4);
    ok(await w.swing(ANA, GOB1));
    expect(w.row(ARIA)).toMatchObject({ attacksMade: 1, actionUsed: true, bonusUsed: false });
    ok(await w.swing(ANA, GOB1));
    expect(w.row(ARIA)).toMatchObject({ attacksMade: 2 });
    expect(await w.swing(ANA, GOB1)).toStrictEqual(refused('nothing_left'));
  });

  test('has the bonus action and the reaction apart, one each', async () => {
    const w = await fight();
    w.roll(12, 1, 12, 4);
    ok(await w.swing(ANA, GOB1, { weaponId: 'longsword' }, { economy: 'bonus' }));
    expect(w.row(ARIA)).toMatchObject({ bonusUsed: true, actionUsed: false, attacksMade: 0 });
    expect(await w.swing(ANA, GOB1, { weaponId: 'longsword' }, { economy: 'bonus' })).toStrictEqual(
      refused('nothing_left'),
    );
    ok(await w.swing(ANA, GOB1, { weaponId: 'longsword' }, { economy: 'reaction' }));
    expect(w.row(ARIA)).toMatchObject({ reactionUsed: true, attacksMade: 0 });
    expect(
      await w.swing(ANA, GOB1, { weaponId: 'longsword' }, { economy: 'reaction' }),
    ).toStrictEqual(refused('nothing_left'));
  });

  test('leaves no attack when the action went on something else', async () => {
    const w = await fight();
    w.row(ARIA).actionUsed = true;
    expect(await w.swing(ANA, GOB1)).toStrictEqual(refused('nothing_left'));
    expect(w.requests()).toHaveLength(0);
  });

  test('is checked before anything is rolled, and for the creature of a group that attacks', async () => {
    const w = await fight();
    w.passTo(GOB1);
    w.roll(12, 1);
    const body = { kind: 'attack', targetId: ARIA, source: { entry: 'Garras' } };
    ok(await w.act(GM, body, { tokenId: GOB1 }));
    expect(w.row(GOB1).attacksMade).toBe(1);
    expect(w.row(GOB2).attacksMade).toBe(0);
    expect(await w.act(GM, body, { tokenId: GOB1 })).toStrictEqual(refused('nothing_left'));
    w.roll(12, 1);
    Object.assign(w.token(GOB2), { x: 2, y: 2 });
    ok(await w.act(GM, body, { tokenId: GOB2 }));
  });
});

const bodyOf = (event: { body: unknown }) => event.body as Record<string, unknown>;
const attackLinesOf = (events: { kind: string; body: unknown }[]) =>
  events.filter((event) => event.kind === 'combat_roll');

describe('an attack that hits', () => {
  test('rolls to hit, rolls the damage and takes it off the target', async () => {
    const w = await fight();
    w.roll(12, 3);
    const reply = await w.swing(ANA, GOB1);
    expect(reply).toMatchObject({ ok: true });
    expect(w.requests().map(({ spec }) => spec)).toStrictEqual(['1d20+5', '1d8+3']);
    expect(w.token(GOB1).hpCurrent).toBe(24);
    expect(w.row(ARIA)).toMatchObject({ attacksMade: 1, actionUsed: true });
  });

  test('tells a player what they rolled and what it did, and nothing of the armour class of a foe', async () => {
    const w = await fight();
    w.roll(12, 3);
    const reply = await w.swing(ANA, GOB1);
    expect(reply).toStrictEqual({
      ok: true,
      round: 1,
      position: expect.any(Number),
      attack: { total: 17, natural: 12, outcome: 'hit', damage: 6 },
    });
  });

  test('tells the game master the armour class too, and the armour class of a friend to anybody', async () => {
    const w = await fight();
    w.roll(12, 3);
    expect(await w.swing(GM, GOB1)).toMatchObject({ attack: { against: 13 } });
    w.fresh();
    w.token(BRAN).x = 2;
    w.token(BRAN).y = 2;
    w.fighters.fighters.set(BRAN, { ...aria, armorClass: 15 });
    w.roll(12, 3);
    expect(await w.swing(ANA, BRAN)).toMatchObject({ attack: { against: 15 } });
  });

  test('writes one line for the game master and one for the group when they differ, tied by a twin', async () => {
    const w = await fight();
    w.roll(12, 3);
    await w.swing(ANA, GOB1);
    const [gm, all, ...rest] = attackLinesOf(w.lines());
    expect(rest).toHaveLength(0);
    expect(w.lines().filter(({ kind }) => kind === 'combat_roll')).toHaveLength(2);
    expect(gm).toMatchObject({
      visibility: 'gm',
      body: { against: 13, outcome: 'hit', what: 'attack' },
    });
    expect(all).toMatchObject({
      visibility: 'all',
      body: { outcome: 'hit', label: 'Espada larga', range: 'melee' },
    });
    expect(bodyOf(all as never)).not.toHaveProperty('against');
    expect(bodyOf(gm as never).twin).toBe(bodyOf(all as never).twin);
    expect(bodyOf(all as never).damage).toMatchObject({ total: 6, damage_type_id: 'slashing' });
  });

  test('doubles the dice of a critical hit and not what is added', async () => {
    const w = await fight();
    w.roll(20, 3);
    expect(await w.swing(ANA, GOB1)).toMatchObject({ attack: { outcome: 'crit', damage: 6 } });
    expect(w.requests().map(({ spec }) => spec)).toStrictEqual(['1d20+5', '2d8+3']);
  });

  test('is a miss with no damage rolled and nothing taken off', async () => {
    const w = await fight();
    w.roll(2);
    const reply = await w.swing(ANA, GOB1);
    expect(reply).toMatchObject({ attack: { total: 7, natural: 2, outcome: 'miss' } });
    expect(reply).not.toMatchObject({ attack: { damage: expect.anything() } });
    expect(w.requests()).toHaveLength(1);
    expect(w.token(GOB1).hpCurrent).toBe(30);
    expect(w.row(ARIA).attacksMade).toBe(1);
    expect(attackLinesOf(w.lines())[1]?.body).not.toHaveProperty('damage');
  });

  test('is a failure at a natural 1 whatever the bonus', async () => {
    const w = await fight();
    w.roll(1);
    expect(
      await w.swing(GM, GOB1, {
        custom: { bonus: 50, damage: '1', damageTypeId: 'fire', range: 'melee' },
      }),
    ).toMatchObject({
      attack: { outcome: 'miss' },
    });
  });
});

describe('the damage', () => {
  test('is a fixed number of a creature that is not rolled', async () => {
    const w = await fight();
    w.passTo(GOB1);
    w.roll(15);
    const reply = await w.act(
      GM,
      { kind: 'attack', targetId: ARIA, source: { entry: 'Aguijón' } },
      { tokenId: GOB1 },
    );
    expect(reply).toMatchObject({ attack: { outcome: 'hit', damage: 1 } });
    expect(w.requests()).toHaveLength(1);
    expect(w.token(ARIA).hpCurrent).toBe(9);
  });

  test('is each type rolled on its own, the first on the attack and the others on a line of their own', async () => {
    const w = await fight();
    w.passTo(GOB1);
    w.roll(15, 2, 3);
    const reply = await w.act(
      GM,
      { kind: 'attack', targetId: ARIA, source: { entry: 'Llamas' } },
      { tokenId: GOB1 },
    );
    expect(reply).toMatchObject({ attack: { damage: 5 } });
    expect(w.requests().map(({ spec }) => spec)).toStrictEqual(['1d20+4', '1d6', '2d4']);
    expect(w.token(ARIA).hpCurrent).toBe(5);
    const effects = w.lines().filter(({ kind }) => kind === 'combat_effect');
    expect(effects.map(({ body }) => bodyOf({ body }))).toMatchObject([
      { what: 'damage', amount: 3, damage_type_id: 'fire' },
    ]);
  });

  test('is halved by a resistance, nothing at all for an immunity, and the more for a weakness', async () => {
    const take = async (defences: object) => {
      const w = await fight();
      w.fighters.fighters.set(GOB1, {
        ...goblin,
        defences: { immunities: [], resistances: [], vulnerabilities: [], ...defences },
      });
      w.roll(12, 7);
      return w.swing(ANA, GOB1);
    };
    expect(await take({ resistances: ['slashing'] })).toMatchObject({ attack: { damage: 5 } });
    expect(await take({ immunities: ['slashing'] })).toMatchObject({ attack: { damage: 0 } });
    expect(await take({ vulnerabilities: ['slashing'] })).toMatchObject({ attack: { damage: 20 } });
    expect(await take({ resistances: ['fire'] })).toMatchObject({ attack: { damage: 10 } });
  });

  test('is shown but not applied to a creature with no hit points', async () => {
    const w = await fight();
    w.token(GOB1).hpCurrent = null;
    w.roll(12, 3);
    expect(await w.swing(ANA, GOB1)).toMatchObject({ attack: { damage: 6 } });
    expect(w.token(GOB1).hpCurrent).toBeNull();
  });

  test('is not rolled at a creature that has no armour class, which is not judged either', async () => {
    const w = await fight();
    w.fighters.fighters.set(GOB1, { initiativeModifier: 0, attacksPerAction: 1 });
    w.roll(12);
    const reply = await w.swing(ANA, GOB1);
    expect(reply).toStrictEqual({
      ok: true,
      round: 1,
      position: expect.any(Number),
      attack: { total: 17, natural: 12, outcome: null },
    });
    expect(w.token(GOB1).hpCurrent).toBe(30);
    expect(attackLinesOf(w.lines())).toHaveLength(1);
    expect(attackLinesOf(w.lines())[0]?.body).not.toHaveProperty('outcome');
  });
});

describe('what the attack does to a creature', () => {
  test('puts a creature down at 0, and says so on a line and in the reply', async () => {
    const w = await fight();
    w.token(GOB1).hpCurrent = 4;
    w.roll(12, 3);
    const reply = await w.swing(ANA, GOB1);
    expect(reply).toMatchObject({ attack: { damage: 6, fell: 'down' } });
    expect(w.token(GOB1).hpCurrent).toBe(0);
    expect(
      w
        .lines()
        .some(({ kind, body }) => kind === 'combat_effect' && bodyOf({ body }).what === 'down'),
    ).toBe(true);
  });

  test('kills it outright when the damage left over reaches its maximum', async () => {
    const w = await fight();
    Object.assign(w.token(GOB1), { hpCurrent: 1, hpMax: 4 });
    w.roll(12, 6);
    expect(await w.swing(ANA, GOB1)).toMatchObject({ attack: { fell: 'dead' } });
  });

  test('drops a character to 0 dying and unconscious, and starts no death saves', async () => {
    const w = await fight();
    w.passTo(GOB1);
    w.token(ARIA).hpCurrent = 3;
    w.roll(15, 3);
    const reply = await w.act(
      GM,
      { kind: 'attack', targetId: ARIA, source: { entry: 'Garras' } },
      { tokenId: GOB1 },
    );
    expect(reply).toMatchObject({ attack: { fell: 'dying' } });
    expect(w.token(ARIA)).toMatchObject({ hpCurrent: 0, conditions: ['unconscious'] });
    const whats = w.lines().map(({ body }) => bodyOf({ body }));
    expect(
      whats.some(
        ({ what, condition_id }) => what === 'condition_on' && condition_id === 'unconscious',
      ),
    ).toBe(true);
  });

  test('takes the temporary hit points of a character first', async () => {
    const w = await fight();
    w.passTo(GOB1);
    w.fighters.fighters.set(ARIA, { ...aria, temporaryHitPoints: 5 });
    w.roll(15, 1);
    await w.act(
      GM,
      { kind: 'attack', targetId: ARIA, source: { entry: 'Garras' } },
      { tokenId: GOB1 },
    );
    expect(w.combats.temporaries.get('ch-aria')).toBe(2);
    expect(w.token(ARIA).hpCurrent).toBe(10);
  });
});

describe('an illusory copy', () => {
  test('is rolled at against the armour class of what it copies and takes no damage, and a player is not told', async () => {
    const w = await fight();
    Object.assign(w.token(GOB2), { copyOf: GOB1, hpCurrent: null, x: 2, y: 2 });
    w.roll(12);
    const reply = await w.swing(ANA, GOB2);
    expect(reply).toStrictEqual({
      ok: true,
      round: 1,
      position: expect.any(Number),
      attack: { total: 17, natural: 12, outcome: null },
    });
    expect(w.requests()).toHaveLength(1);
    const [gm, all] = attackLinesOf(w.lines());
    expect(bodyOf(gm as never)).toMatchObject({ outcome: 'hit', against: 13 });
    expect(bodyOf(all as never)).not.toHaveProperty('outcome');
  });

  test('is told as a miss when it is missed, as a real creature would be', async () => {
    const w = await fight();
    Object.assign(w.token(GOB2), { copyOf: GOB1, hpCurrent: null, x: 2, y: 2 });
    w.roll(2);
    expect(await w.swing(ANA, GOB2)).toMatchObject({ attack: { total: 7, outcome: 'miss' } });
    const [gm, all] = attackLinesOf(w.lines());
    expect(bodyOf(gm as never)).toMatchObject({ outcome: 'miss' });
    expect(bodyOf(all as never)).toMatchObject({ outcome: 'miss' });
  });

  test('is told in full to the game master', async () => {
    const w = await fight();
    Object.assign(w.token(GOB2), { copyOf: GOB1, hpCurrent: null, x: 2, y: 2 });
    w.roll(12);
    expect(await w.swing(GM, GOB2)).toMatchObject({ attack: { outcome: 'hit', against: 13 } });
    expect(w.requests()).toHaveLength(1);
  });
});

describe('what an attacker hides', () => {
  test('is a creature the group does not see, which the group is told of without a name or a label', async () => {
    const w = await fight();
    w.passTo(GOB1);
    w.token(GOB1).hidden = true;
    w.roll(15, 3);
    await w.act(
      GM,
      { kind: 'attack', targetId: ARIA, source: { entry: 'Garras' } },
      { tokenId: GOB1 },
    );
    const all = w
      .lines()
      .find(({ kind, visibility }) => kind === 'combat_roll' && visibility === 'all') as never;
    expect(bodyOf(all)).toMatchObject({ who: null });
    expect(bodyOf(all)).not.toHaveProperty('label');
    expect(w.dice.requests.at(-2)?.visibility).toBe('gm');
  });

  test('is written for the game master alone when the group sees neither', async () => {
    const w = await fight();
    w.passTo(GOB1);
    Object.assign(w.token(GOB1), { hidden: true });
    Object.assign(w.token(GOB2), { hidden: true, x: 2, y: 2, hpCurrent: 30 });
    w.token(ARIA).visibleToParty = false;
    w.token(ARIA).hidden = true;
    w.roll(15, 3);
    await w.act(
      GM,
      { kind: 'attack', targetId: GOB2, source: { entry: 'Garras' } },
      { tokenId: GOB1 },
    );
    expect(attackLinesOf(w.lines())).toHaveLength(1);
    expect(attackLinesOf(w.lines())[0]).toMatchObject({ visibility: 'gm' });
  });
});

describe('asking twice, and the board that moves', () => {
  test('writes once what is asked with the same key, and says so the second time', async () => {
    const w = await fight();
    w.roll(12, 3);
    const key = 'f0000000-0000-4000-8000-0000000000bb';
    const first = await w.swing(ANA, GOB1, undefined, undefined, { key });
    const again = await w.swing(ANA, GOB1, undefined, undefined, { key });
    expect(first).toMatchObject({ ok: true, attack: { damage: 6 } });
    expect(again).toStrictEqual({
      ok: true,
      round: 1,
      position: expect.any(Number),
      replayed: true,
    });
    expect(w.token(GOB1).hpCurrent).toBe(24);
    expect(w.row(ARIA).attacksMade).toBe(1);
    expect(w.requests()).toHaveLength(2);
  });

  test('says replayed too when the same request got in between the check and the write', async () => {
    const w = await fight();
    w.roll(12, 3);
    const real = w.combats.apply;
    w.combats.apply = async (input) => {
      w.combats.keys.push(input.requestKey);
      return real(input);
    };
    expect(await w.swing(ANA, GOB1)).toMatchObject({ ok: true, replayed: true });
  });

  test('is worked out again, with the same dice, when the board moved while it was', async () => {
    const w = await fight();
    w.roll(12, 3);
    w.combats.beforeApply(() => {
      w.boards.board.version += 1;
    });
    expect(await w.swing(ANA, GOB1)).toMatchObject({ ok: true, attack: { damage: 6 } });
    expect(w.requests()).toHaveLength(4);
    expect(w.token(GOB1).hpCurrent).toBe(24);
    expect(w.combats.keys).toHaveLength(1);
  });

  test('is a conflict when the board moves again', async () => {
    const w = await fight();
    w.roll(12, 3);
    const bump = () => {
      w.boards.board.version += 1;
      w.combats.beforeApply(bump);
    };
    w.combats.beforeApply(bump);
    expect(await w.swing(ANA, GOB1)).toStrictEqual(refused('conflict'));
    expect(w.token(GOB1).hpCurrent).toBe(30);
  });

  test('is refused when the turn moved while it was, and writes nothing', async () => {
    const w = await fight();
    w.roll(12, 3);
    w.combats.beforeApply(() => {
      Object.assign(w.combats.combat as object, { position: 99 });
    });
    expect(await w.swing(ANA, GOB1)).toStrictEqual(refused('turn_moved'));
    expect(w.token(GOB1).hpCurrent).toBe(30);
  });

  test('says no more of a combat that is gone than that there is none', async () => {
    const w = await fight();
    w.combats.combat = null;
    expect(await w.swing(ANA, GOB1)).toStrictEqual(refused('no_combat'));
  });
});

describe('the dice failing', () => {
  test.each(['rate_limited', 'unavailable', 'conflict'] as const)(
    'answers %s and writes nothing',
    async (error) => {
      const w = await fight();
      w.dice.failNext(error);
      expect(await w.swing(ANA, GOB1)).toStrictEqual(refused(error));
      expect(w.token(GOB1).hpCurrent).toBe(30);
      expect(w.combats.keys).toHaveLength(0);
      expect(w.row(ARIA).attacksMade).toBe(0);
    },
  );

  test('is the same when it is the damage that fails', async () => {
    const w = await fight();
    w.roll(12);
    const asked = w.dice.requests.length;
    w.dice.failOnRequest(asked + 2, 'rate_limited');
    expect(await w.swing(ANA, GOB1)).toStrictEqual(refused('rate_limited'));
    expect(w.combats.keys).toHaveLength(0);
  });
});

describe('what a turn spends moves the board', () => {
  test('so that a second request made on the same turn is worked out again and finds nothing left', async () => {
    const w = await fight();
    w.row(ARIA).actionUsed = true;
    w.row(ARIA).attacksMade = 1;
    w.roll(2, 2);
    const real = w.combats.apply;
    let once = true;
    w.combats.apply = async (input) => {
      if (once) {
        once = false;
        await real({
          ...input,
          requestKey: 'f0000000-0000-4000-8000-0000000000cc',
          tokens: [],
          sheets: [],
          spent: [{ tokenId: ARIA, attacksMade: 1 }],
        });
      }
      return real(input);
    };
    expect(await w.swing(ANA, GOB1, { weaponId: 'longsword' }, {}, {})).toStrictEqual(
      refused('nothing_left'),
    );
    expect(w.row(ARIA).attacksMade).toBe(2);
  });

  test('is the same for a miss that changes no token', async () => {
    const w = await fight();
    w.roll(2, 2);
    const before = w.boards.board.version;
    ok(await w.swing(ANA, GOB1));
    expect(w.boards.board.version).toBe(before + 1);
  });
});

const llamarada = {
  id: 'Llamarada',
  name: 'Llamarada',
  abilityId: 'dex' as const,
  dc: 13,
  damage: [{ dice: '4d6', damageTypeId: 'fire' }],
  halfOnSuccess: true,
};

async function caster() {
  const w = await fight();
  w.fighters.fighters.set(GOB1, { ...goblin, saves: [llamarada] });
  w.fighters.fighters.set(ARIA, { ...aria, saveBonuses: { dex: 2 } });
  w.fighters.fighters.set(BRAN, { initiativeModifier: 0, attacksPerAction: 1, saveBonuses: {} });
  w.passTo(GOB1);
  const cast = (
    targetIds: string[],
    source: object = { entry: 'Llamarada' },
    extra: object = {},
    user = GM,
    tokenId = GOB1,
  ) => w.act(user, { kind: 'save', targetIds, source, ...extra }, { tokenId });
  return { ...w, cast };
}

describe('a saving throw', () => {
  test('is for the game master only', async () => {
    const w = await fight();
    expect(
      await w.act(ANA, { kind: 'save', targetIds: [GOB1], source: { entry: 'x' } }),
    ).toStrictEqual(refused('forbidden'));
    expect(w.requests()).toHaveLength(0);
  });

  test('rolls the damage once and a save for each target: failure takes all, success half', async () => {
    const w = await caster();
    w.roll(10, 5, 15);
    const reply = await w.cast([ARIA, BRAN]);
    expect(reply).toMatchObject({
      ok: true,
      saves: [
        { tokenId: ARIA, total: 7, natural: 5, outcome: 'failure', damage: 10, fell: 'dying' },
        { tokenId: BRAN, total: 15, natural: 15, outcome: 'success', damage: 5 },
      ],
    });
    expect(w.requests().map(({ spec }) => spec)).toStrictEqual(['4d6', '1d20+2', '1d20+0']);
    expect(w.token(ARIA).hpCurrent).toBe(0);
    expect(w.token(BRAN).hpCurrent).toBe(7);
    expect(w.row(GOB1)).toMatchObject({ actionUsed: true, attacksMade: 0 });
  });

  test('is rolled with disadvantage by who is restrained and with advantage by who dodges', async () => {
    const w = await caster();
    w.token(ARIA).conditions = ['restrained'];
    w.row(BRAN).dodging = true;
    w.roll(10, 5, 15);
    await w.cast([ARIA, BRAN]);
    expect(w.requests().map(({ spec }) => spec)).toStrictEqual(['4d6', '2d20kl1+2', '2d20kh1+0']);
  });

  test('is written as a roll for each target and the damage as effects, with the difficulty', async () => {
    const w = await caster();
    w.roll(10, 5, 15);
    await w.cast([ARIA, BRAN]);
    const rolls = w.lines().filter(({ kind }) => kind === 'combat_roll');
    const told = rolls
      .filter(({ visibility }) => visibility === 'all')
      .map(({ body }) => bodyOf({ body }));
    expect(told).toMatchObject([
      { what: 'save', against: 13, outcome: 'failure', label: 'Llamarada' },
      { what: 'save', against: 13, outcome: 'success', label: 'Llamarada' },
    ]);
    const damage = w
      .lines()
      .filter(({ kind, visibility }) => kind === 'combat_effect' && visibility !== 'gm')
      .map(({ body }) => bodyOf({ body }));
    expect(damage).toMatchObject([
      { what: 'damage', amount: 10, damage_type_id: 'fire' },
      { what: 'dying' },
      { what: 'condition_on', condition_id: 'unconscious' },
      { what: 'damage', amount: 5, damage_type_id: 'fire' },
    ]);
  });

  test('takes nothing of a success when it does not halve', async () => {
    const w = await caster();
    w.fighters.fighters.set(GOB1, { ...goblin, saves: [{ ...llamarada, halfOnSuccess: false }] });
    w.roll(10, 20);
    expect(await w.cast([ARIA])).toMatchObject({ saves: [{ outcome: 'success', damage: 0 }] });
    expect(w.token(ARIA).hpCurrent).toBe(10);
    expect(w.lines().some(({ kind }) => kind === 'combat_effect')).toBe(false);
  });

  test('applies the defences of each target to each type', async () => {
    const w = await caster();
    w.fighters.fighters.set(BRAN, {
      initiativeModifier: 0,
      attacksPerAction: 1,
      defences: { immunities: ['fire'], resistances: [], vulnerabilities: [] },
    });
    w.roll(10, 1);
    expect(await w.cast([BRAN])).toMatchObject({ saves: [{ damage: 0 }] });
    expect(w.token(BRAN).hpCurrent).toBe(12);
  });

  test('is a number that is not rolled when the damage is fixed', async () => {
    const w = await caster();
    w.roll(1);
    const custom = { custom: { abilityId: 'dex', dc: 20, damage: '3', damageTypeId: 'fire' } };
    expect(await w.cast([ARIA], custom)).toMatchObject({ saves: [{ damage: 3 }] });
    expect(w.requests()).toHaveLength(1);
    expect(w.token(ARIA).hpCurrent).toBe(7);
  });

  test('takes the temporary hit points first, and leaves a creature with no hit points alone', async () => {
    const w = await caster();
    w.fighters.fighters.set(ARIA, { ...aria, temporaryHitPoints: 5 });
    w.token(BRAN).hpCurrent = null;
    w.roll(1, 1);
    const custom = { custom: { abilityId: 'dex', dc: 20, damage: '3', damageTypeId: 'fire' } };
    await w.cast([ARIA, BRAN], custom);
    expect(w.combats.temporaries.get('ch-aria')).toBe(2);
    expect(w.token(BRAN).hpCurrent).toBeNull();
  });

  test('gives a condition on a failure, once, and not on a success', async () => {
    const w = await caster();
    w.token(BRAN).conditions = ['frightened'];
    w.roll(2, 2, 19);
    const custom = { custom: { abilityId: 'wis', dc: 10, conditionId: 'frightened' } };
    expect(await w.cast([ARIA, BRAN], custom)).toMatchObject({
      saves: [{ outcome: 'failure' }, { outcome: 'failure' }],
    });
    expect(w.token(ARIA).conditions).toStrictEqual(['frightened']);
    expect(w.token(BRAN).conditions).toStrictEqual(['frightened']);
    const on = w.lines().filter(({ body }) => bodyOf({ body }).what === 'condition_on');
    expect(on).toHaveLength(1);
    const w2 = await caster();
    w2.roll(19);
    await w2.cast([ARIA], custom);
    expect(w2.token(ARIA).conditions).toStrictEqual([]);
  });

  test('keeps the condition of a fall and adds the one it gives', async () => {
    const w = await caster();
    w.token(ARIA).hpCurrent = 2;
    w.roll(1);
    const custom = {
      custom: { abilityId: 'dex', dc: 20, damage: '5', damageTypeId: 'fire', conditionId: 'prone' },
    };
    await w.cast([ARIA], custom);
    expect(w.token(ARIA).conditions).toStrictEqual(['unconscious', 'prone']);
  });

  test('fails without a roll for a creature that cannot save, and says it on no roll line', async () => {
    const w = await caster();
    w.token(ARIA).conditions = ['paralyzed'];
    w.roll(1);
    const reply = await w.cast([ARIA, BRAN], {
      custom: { abilityId: 'dex', dc: 5, damage: '2', damageTypeId: 'fire' },
    });
    expect(reply).toMatchObject({
      saves: [
        { tokenId: ARIA, total: null, natural: null, outcome: 'failure', damage: 2 },
        { tokenId: BRAN },
      ],
    });
    expect(w.requests()).toHaveLength(1);
  });

  test('is refused when it would write nothing', async () => {
    const w = await caster();
    w.token(ARIA).conditions = ['paralyzed'];
    expect(await w.cast([ARIA], { custom: { abilityId: 'dex', dc: 5 } })).toStrictEqual(
      refused('invalid_request'),
    );
  });

  test('is judged with the penalty of a creature that is exhausted', async () => {
    const w = await caster();
    w.token(ARIA).exhaustion = 2;
    w.roll(10, 12);
    await w.cast([ARIA]);
    expect(w.requests().at(1)?.spec).toBe('1d20-2');
  });

  test('is refused for an effect the creature has not, a target that is not there or cannot take it', async () => {
    const w = await caster();
    expect(await w.cast([ARIA], { entry: 'Aliento' })).toStrictEqual(refused('unknown_attack'));
    expect(await w.cast([ARIA, 'a0000000-0000-4000-8000-0000000000ff'])).toStrictEqual(
      refused('target_not_found'),
    );
    w.token(BRAN).hpCurrent = 0;
    w.token(BRAN).deathSaves = { successes: 0, failures: 3, stable: false };
    expect(await w.cast([ARIA, BRAN])).toStrictEqual(refused('invalid_target'));
    Object.assign(w.token(BRAN), {
      copyOf: ARIA,
      hpCurrent: null,
      deathSaves: { successes: 0, failures: 0, stable: false },
    });
    expect(await w.cast([BRAN])).toStrictEqual(refused('invalid_target'));
    w.row(GOB1).actionUsed = true;
    expect(await w.cast([ARIA])).toStrictEqual(refused('nothing_left'));
    expect(w.requests()).toHaveLength(0);
  });

  test('takes the whole action even after an attack, and the bonus action when asked', async () => {
    const w = await caster();
    w.row(GOB1).attacksMade = 1;
    w.row(GOB1).actionUsed = true;
    expect(await w.cast([ARIA])).toStrictEqual(refused('nothing_left'));
    w.roll(10, 15);
    expect(await w.cast([ARIA], { entry: 'Llamarada' }, { economy: 'bonus' })).toMatchObject({
      ok: true,
    });
    expect(w.row(GOB1).bonusUsed).toBe(true);
  });

  test('fails with the dice', async () => {
    const w = await caster();
    w.dice.failNext('rate_limited');
    expect(await w.cast([ARIA])).toStrictEqual(refused('rate_limited'));
    const again = await caster();
    again.roll(10);
    again.dice.failOnRequest(again.dice.requests.length + 2, 'unavailable');
    expect(await again.cast([ARIA])).toStrictEqual(refused('unavailable'));
    expect(again.combats.keys).toHaveLength(0);
  });

  test('does not give away the name of an effect of a creature the group cannot see', async () => {
    const w = await caster();
    w.token(GOB1).hidden = true;
    w.roll(10, 5);
    await w.cast([ARIA]);
    const all = w
      .lines()
      .find(({ kind, visibility }) => kind === 'combat_roll' && visibility === 'all');
    expect(bodyOf(all as never)).not.toHaveProperty('label');
    expect(w.dice.requests.at(-2)?.visibility).toBe('gm');
  });
});

describe('the actions of a turn', () => {
  const take = (w: Awaited<ReturnType<typeof fight>>, action: string, extra: object = {}) =>
    w.act(ANA, { kind: 'action', action, ...extra });

  test.each([
    ['dash', { dashes: 1 }],
    ['disengage', { disengaged: true }],
    ['dodge', { dodging: true }],
  ])('%s takes the action and sets what it gives', async (action, flags) => {
    const w = await fight();
    expect(await take(w, action)).toMatchObject({ ok: true });
    expect(w.row(ARIA)).toMatchObject({ actionUsed: true, bonusUsed: false, ...flags });
    expect(
      w.lines().map(({ kind, body }) => [kind, bodyOf({ body }).what, bodyOf({ body }).action_id]),
    ).toContainEqual(['combat_effect', 'action', action]);
    expect(await take(w, action)).toStrictEqual(refused('nothing_left'));
  });

  test('can be taken with the bonus action', async () => {
    const w = await fight();
    await take(w, 'dash', { economy: 'bonus' });
    expect(w.row(ARIA)).toMatchObject({ bonusUsed: true, actionUsed: false, dashes: 1 });
  });

  test('is not for a creature that cannot act', async () => {
    const w = await fight();
    w.token(ARIA).conditions = ['stunned'];
    expect(await take(w, 'dodge')).toStrictEqual(refused('cannot_act'));
  });

  test('takes the action as the attacks of the action do not', async () => {
    const w = await fight();
    w.roll(12, 1);
    await w.swing(ANA, GOB1);
    expect(await take(w, 'dodge')).toStrictEqual(refused('nothing_left'));
  });

  test('standing up costs half the movement and puts the creature on its feet', async () => {
    const w = await fight();
    w.token(ARIA).conditions = ['prone'];
    expect(await take(w, 'stand')).toMatchObject({ ok: true });
    expect(w.token(ARIA).conditions).toStrictEqual([]);
    expect(w.row(ARIA)).toMatchObject({ movedFeet: 15, actionUsed: false });
    const effect = w.lines().map(({ body }) => bodyOf({ body }));
    expect(effect).toMatchObject([{ what: 'condition_off', condition_id: 'prone' }]);
  });

  test('is refused when the creature is not prone, has not the movement or cannot act', async () => {
    const w = await fight();
    expect(await take(w, 'stand')).toStrictEqual(refused('not_prone'));
    w.token(ARIA).conditions = ['prone'];
    w.row(ARIA).movedFeet = 20;
    expect(await take(w, 'stand')).toStrictEqual(refused('nothing_left'));
    w.row(ARIA).dashes = 1;
    expect(await take(w, 'stand')).toMatchObject({ ok: true });
    const stunned = await fight();
    stunned.token(ARIA).conditions = ['prone', 'stunned'];
    expect(await take(stunned, 'stand')).toStrictEqual(refused('cannot_act'));
  });
});

describe('what an action or a save spends moves the board too', () => {
  test('so that two requests for the same action are not both written', async () => {
    const w = await fight();
    const real = w.combats.apply;
    let once = true;
    w.combats.apply = async (input) => {
      if (once) {
        once = false;
        await real({
          ...input,
          requestKey: 'f0000000-0000-4000-8000-0000000000dd',
          tokens: [],
          sheets: [],
          spent: [{ tokenId: ARIA, actionUsed: true, dodging: true }],
        });
      }
      return real(input);
    };
    expect(await w.act(ANA, { kind: 'action', action: 'dash' })).toStrictEqual(
      refused('nothing_left'),
    );
    expect(w.row(ARIA).dashes).toBe(0);
  });

  test('and so do a save and a dash made by the game master', async () => {
    const w = await caster();
    w.roll(10, 5);
    const before = w.boards.board.version;
    ok(await w.cast([ARIA]));
    expect(w.boards.board.version).toBeGreaterThan(before);
  });
});

describe('a saving throw of a creature that is not in the fight, or that the group does not see', () => {
  test('is rolled all the same, and sealed for the game master', async () => {
    const w = await caster();
    w.roll(10, 5);
    expect(await w.cast([SHADE])).toMatchObject({
      saves: [{ tokenId: SHADE, outcome: 'failure' }],
    });
    expect(w.dice.requests.at(-1)?.visibility).toBe('gm');
  });
});

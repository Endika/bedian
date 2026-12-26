import { describe, expect, test } from 'vitest';
import { srdCombat } from '../../../src/domain/mechanics/srd/srdCombat';
import { companionSeat, GM_SEAT } from '../../../src/server/combat/aiCombat';
import { MAX_COMBATANTS } from '../../../src/server/combat/combatBody';
import { createCombatJoin } from '../../../src/server/combat/joinCombat';
import type { FighterAttack } from '../../../src/server/combat/ports';
import { ARIA, BRAN, CAMPAIGN, cast, GM, GOB1, GOB2, KEY, LIA, ORC, SHADE, world } from './world';

const FOES = [ARIA, BRAN, GOB1, GOB2, ORC];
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
const sword: FighterAttack = { ...claws, source: 'weapon', id: 'longsword', name: 'Espada' };

/** Initiative: the goblins first (18), then the orc (10), then Aria (5) and Bran (4). */
const GOBLINS_FIRST = [5, 4, 18, 10];

async function begun(naturals: number[] = GOBLINS_FIRST, tokenIds = FOES) {
  const w = world({ naturals: [...naturals] });
  const reply = await w.ai.start(CAMPAIGN, 'step-1:1:0', { tokenIds });
  expect(reply.ok).toBe(true);
  return w;
}

describe('beginning a combat', () => {
  test('begins it as the AI, with nobody to have started it, and without settling the first turn', async () => {
    const w = world({ naturals: [20, 4, 10, 5, 12] });
    Object.assign(w.token(ARIA), {
      hpCurrent: 0,
      deathSaves: { successes: 0, failures: 0, stable: false },
    });
    const reply = await w.ai.start(CAMPAIGN, 'step-1:1:0', { tokenIds: FOES });
    expect(reply).toMatchObject({ ok: true });
    expect(w.combats.combat?.id).toBe((reply as { combatId: string }).combatId);
    expect(w.combats.combat?.position).toBe(1);
    expect(w.dice.requests).toHaveLength(4);
    expect(w.combats.events.every(({ actor }) => actor.kind === 'ai_gm')).toBe(true);
    expect(w.combats.events.at(-1)?.body.step).toBe('turn');
  });

  test('settles the first turn when it is asked to, as a combat settles it: a dying character rolls its save', async () => {
    const w = world({ naturals: [20, 4, 10, 5, 12] });
    Object.assign(w.token(ARIA), {
      hpCurrent: 0,
      deathSaves: { successes: 0, failures: 0, stable: false },
    });
    await w.ai.start(CAMPAIGN, 'step-1:1:0', { tokenIds: FOES });
    const settled = await w.ai.settle(CAMPAIGN, 'settle-1');
    expect(settled).toMatchObject({ ok: true, ended: false });
    expect(w.dice.requests).toHaveLength(5);
    expect(w.dice.requests[4]).toMatchObject({ spec: '1d20' });
    expect(w.combats.events.some(({ body }) => body.what === 'death_save')).toBe(true);
  });

  test('says the same of the same call, and does nothing the second time', async () => {
    const w = await begun();
    const events = w.combats.events.length;
    const first = w.combats.combat?.id;
    expect(await w.ai.start(CAMPAIGN, 'step-1:1:0', { tokenIds: FOES })).toStrictEqual({
      ok: true,
      combatId: first,
    });
    expect(w.combats.events).toHaveLength(events);
  });

  test('says why it could not begin', async () => {
    const w = world();
    for (const id of [GOB1, GOB2, ORC]) Object.assign(w.token(id), { visibleToParty: false });
    expect(await w.ai.start(CAMPAIGN, 'k', { tokenIds: [ARIA, BRAN] })).toStrictEqual({
      ok: false,
      error: 'no_foes',
    });
    expect(
      await w.ai.start(CAMPAIGN, 'k', { tokenIds: [ARIA, GOB1], surprised: [ORC] }),
    ).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    w.combats.campaignOf = async () => null;
    expect(await w.ai.start(CAMPAIGN, 'k', { tokenIds: FOES })).toStrictEqual({
      ok: false,
      error: 'campaign_not_found',
    });
  });
});

describe('joining a combat that is on', () => {
  test('adds the creatures with their own initiative, ahead of the ones that tie with them, and leaves the turn where it is', async () => {
    const w = await begun();
    w.dice.naturals.push(18);
    const events = w.combats.events.length;
    const reply = await w.ai.start(CAMPAIGN, 'step-2:1:0', { tokenIds: [SHADE] });
    expect(reply).toStrictEqual({ ok: true, combatId: w.combats.combat?.id, joined: 1 });
    const order = w.combats.combat?.combatants.map(({ tokenId, position }) => [tokenId, position]);
    expect(order).toStrictEqual([
      [GOB1, 1],
      [GOB2, 1],
      [SHADE, 2],
      [ORC, 3],
      [ARIA, 4],
      [BRAN, 5],
    ]);
    expect(w.combats.combat?.position).toBe(1);
    expect(w.combats.events.slice(events)).toMatchObject([
      {
        actor: { kind: 'ai_gm' },
        kind: 'combat_roll',
        visibility: 'gm',
        body: { what: 'initiative' },
      },
    ]);
  });

  test('says nothing was added when every creature is in the order already', async () => {
    const w = await begun();
    const events = w.combats.events.length;
    expect(await w.ai.start(CAMPAIGN, 'step-2:1:0', { tokenIds: [GOB1, ORC] })).toStrictEqual({
      ok: true,
      combatId: w.combats.combat?.id,
      joined: 0,
    });
    expect(w.combats.events).toHaveLength(events);
  });

  test('refuses a mix, a creature that is not there, one that has fallen and too many', async () => {
    const w = await begun();
    expect(await w.ai.start(CAMPAIGN, 'a', { tokenIds: [GOB1, SHADE] })).toStrictEqual({
      ok: false,
      error: 'already_in_combat',
    });
    expect(
      await w.ai.start(CAMPAIGN, 'b', { tokenIds: ['a0000000-0000-4000-8000-0000000000aa'] }),
    ).toStrictEqual({ ok: false, error: 'token_not_found' });
    w.token(SHADE).hpCurrent = 0;
    expect(await w.ai.start(CAMPAIGN, 'c', { tokenIds: [SHADE] })).toStrictEqual({
      ok: false,
      error: 'token_down',
    });
    w.token(SHADE).hpCurrent = 16;
    const combat = w.combats.combat as { combatants: unknown[] };
    combat.combatants = Array.from({ length: 100 }, (_, n) => ({
      ...(combat.combatants[0] as object),
      n,
    }));
    expect(await w.ai.start(CAMPAIGN, 'd', { tokenIds: [SHADE] })).toStrictEqual({
      ok: false,
      error: 'too_many_groups',
    });
  });

  test('says why a roll failed, and that the turn moved', async () => {
    const w = await begun();
    w.dice.failNext('rate_limited');
    expect(await w.ai.start(CAMPAIGN, 'a', { tokenIds: [SHADE] })).toStrictEqual({
      ok: false,
      error: 'rate_limited',
    });
    w.dice.naturals.push(9);
    const real = w.combats.join;
    w.combats.join = async (input) => {
      (w.combats.combat as { position: number }).position += 1;
      return real(input);
    };
    expect(await w.ai.start(CAMPAIGN, 'b', { tokenIds: [SHADE] })).toStrictEqual({
      ok: false,
      error: 'turn_moved',
    });
  });

  test('is told there is no board, no combat, or no rules', async () => {
    const w = await begun();
    (w.combats.combat as { boardId: string }).boardId = 'b0000000-0000-4000-8000-0000000000ff';
    expect(await w.ai.start(CAMPAIGN, 'a', { tokenIds: [SHADE] })).toStrictEqual({
      ok: false,
      error: 'board_not_found',
    });
    w.combats.campaign.profileId = 'house';
    expect(await w.ai.start(CAMPAIGN, 'b', { tokenIds: [SHADE] })).toStrictEqual({
      ok: false,
      error: 'unavailable',
    });
  });
});

describe('where the combat stands', () => {
  test('says the turn and the creatures of its slot, or that there is none', async () => {
    const w = world({ naturals: [...GOBLINS_FIRST] });
    expect(await w.ai.turn(CAMPAIGN)).toBeNull();
    await w.ai.start(CAMPAIGN, 'k', { tokenIds: FOES });
    expect(await w.ai.turn(CAMPAIGN)).toStrictEqual({
      combatId: w.combats.combat?.id,
      round: 1,
      position: 1,
      tokenIds: [GOB1, GOB2],
    });
  });

  test('reads the tokens of its board as the combat does, or none when there is no combat', async () => {
    const w = world({ naturals: [...GOBLINS_FIRST] });
    expect(await w.ai.tokens(CAMPAIGN)).toStrictEqual([]);
    await w.ai.start(CAMPAIGN, 'k', { tokenIds: FOES });
    Object.assign(w.token(ARIA), { hpCurrent: 3 });
    const aria = (await w.ai.tokens(CAMPAIGN)).find(({ id }) => id === ARIA);
    expect(aria?.hpCurrent).toBe(3);
  });

  test('says whether the turn is of an ally with nothing to play', async () => {
    const plain = { characterId: null, ownerId: null, hpCurrent: null, hpMax: null };
    const w = world({
      tokens: cast().map((token) => (token.id === ARIA ? { ...token, ...plain } : token)),
      naturals: [20, 5, 3],
    });
    expect(await w.ai.nothingToPlay(CAMPAIGN)).toBe(false);
    await w.ai.start(CAMPAIGN, 'k', { tokenIds: [ARIA, GOB1, GOB2, ORC] });
    expect(await w.ai.nothingToPlay(CAMPAIGN)).toBe(true);
  });

  test('says the AI plays alone once the players have fallen, if it is the game master', async () => {
    const w = await begun();
    expect(await w.ai.playsAlone(CAMPAIGN)).toBe(false);
    for (const tokenId of [ARIA, BRAN]) Object.assign(w.token(tokenId), { hpCurrent: 0 });
    expect(await w.ai.playsAlone(CAMPAIGN)).toBe(true);
    w.combats.campaign.gmMode = 'copiloto';
    expect(await w.ai.playsAlone(CAMPAIGN)).toBe(false);
    w.combats.campaign.gmMode = 'ia';
    const { campaignOf } = w.combats;
    w.combats.campaignOf = async () => null;
    expect(await w.ai.playsAlone(CAMPAIGN)).toBe(false);
    w.combats.campaignOf = campaignOf;
    w.combats.combat = null;
    expect(await w.ai.playsAlone(CAMPAIGN)).toBe(false);
  });

  test('settles nothing when the combat is over, or the campaign is not known', async () => {
    const w = world();
    expect(await w.ai.settle(CAMPAIGN, 'k')).toStrictEqual({ ok: true, ended: true });
    w.combats.campaign.profileId = 'house';
    expect(await w.ai.settle(CAMPAIGN, 'k')).toStrictEqual({
      ok: false,
      error: 'campaign_not_found',
    });
    w.combats.campaignOf = async () => null;
    expect(await w.ai.settle(CAMPAIGN, 'k')).toStrictEqual({
      ok: false,
      error: 'campaign_not_found',
    });
  });
});

describe('ending a combat', () => {
  test('ends it as the AI, who says so in the record', async () => {
    const w = await begun();
    expect(await w.ai.end(CAMPAIGN)).toStrictEqual({ ok: true, ended: true });
    expect(w.combats.combat).toBeNull();
    expect(w.combats.events.at(-1)).toMatchObject({
      actor: { kind: 'ai_gm' },
      body: { step: 'end', reason: 'gm' },
    });
    expect(await w.ai.end(CAMPAIGN)).toStrictEqual({ ok: true, ended: false });
  });
});

describe('acting in a combat', () => {
  const attack = (targetId: string, source: object = { entry: 'Garras' }) => ({
    kind: 'attack',
    targetId,
    source,
  });

  async function goblinsTurn(extra: number[] = []) {
    const w = await begun();
    w.dice.naturals.push(...extra);
    w.fighters.fighters.set(GOB1, {
      initiativeModifier: 0,
      attacksPerAction: 1,
      attacks: [claws],
    });
    w.fighters.fighters.set(ARIA, { initiativeModifier: 0, attacksPerAction: 1, armorClass: 12 });
    return w;
  }

  test('lets the AI attack with a creature of the turn, rolled as the owner and written as the AI', async () => {
    const w = await goblinsTurn([15, 4]);
    const reply = await w.ai.act(CAMPAIGN, 'step-3:1:0', GOB1, attack(ARIA));
    expect(reply).toMatchObject({
      ok: true,
      round: 1,
      position: 1,
      attack: { outcome: 'hit', damage: 6 },
    });
    expect(w.token(ARIA).hpCurrent).toBe(4);
    expect(w.combats.events.at(-1)?.actor).toStrictEqual({ kind: 'ai_gm' });
    expect(w.dice.requests.at(-1)?.rollerId).toBe('owner');
  });

  test('refuses what is not valid, and what is not of the turn', async () => {
    const w = await goblinsTurn();
    expect(await w.ai.act(CAMPAIGN, 'k1', GOB1, { kind: 'nothing' })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    expect(await w.ai.act(CAMPAIGN, 'k2', ORC, attack(ARIA))).toStrictEqual({
      ok: false,
      error: 'not_your_turn',
    });
    w.combats.campaignOf = async () => null;
    expect(await w.ai.act(CAMPAIGN, 'k3', GOB1, attack(ARIA))).toStrictEqual({
      ok: false,
      error: 'campaign_not_found',
    });
  });

  describe('a companion', () => {
    async function liasTurn() {
      const w = world({ naturals: [5, 4, 18, 10, 20] });
      w.seats.cast.set('ch-lia', { seatId: 'seat-lia', ai: true });
      await w.start(GM, { campaignId: CAMPAIGN, requestKey: KEY, tokenIds: [LIA, ...FOES] });
      w.fighters.fighters.set(LIA, {
        initiativeModifier: 0,
        attacksPerAction: 1,
        attacks: [sword],
      });
      w.fighters.fighters.set(GOB1, { initiativeModifier: 0, attacksPerAction: 1, armorClass: 13 });
      return w;
    }
    const weapon = (targetId: string) => ({
      kind: 'attack',
      targetId,
      source: { weaponId: 'longsword' },
    });

    test('attacks with its own creature, as a player does: it is told nothing of the armour class of a foe', async () => {
      const w = await liasTurn();
      w.dice.naturals.push(15, 4);
      const reply = await w.aiAs(companionSeat('seat-lia')).act(CAMPAIGN, 'k', LIA, weapon(GOB1));
      expect(reply).toMatchObject({ ok: true, attack: { outcome: 'hit' } });
      expect(reply).not.toHaveProperty('attack.against');
      expect(w.combats.events.at(-1)?.actor).toStrictEqual({
        kind: 'companion',
        seatId: 'seat-lia',
      });
    });

    test('strikes with a spell of its own', async () => {
      const w = await liasTurn();
      w.dice.naturals.push(15, 4);
      const lia = w.aiAs(companionSeat('seat-lia'));
      const bolt = { bonus: 7, damage: '4d6', damageTypeId: 'radiant', range: 'ranged' };
      expect(
        await lia.act(CAMPAIGN, 'b', LIA, {
          kind: 'attack',
          targetId: GOB1,
          source: { custom: bolt },
        }),
      ).toMatchObject({ ok: true, attack: { outcome: 'hit' } });
    });

    test('makes the creatures it sees save against a spell, and none it does not see', async () => {
      const w = await liasTurn();
      const lia = w.aiAs(companionSeat('seat-lia'));
      const flame = (targetId: string) => ({
        kind: 'save',
        targetIds: [targetId],
        source: {
          custom: { abilityId: 'dex', dc: 15, damage: '2d8', damageTypeId: 'radiant' },
        },
      });
      expect(await lia.act(CAMPAIGN, 's', LIA, flame(SHADE))).toStrictEqual({
        ok: false,
        error: 'target_not_found',
      });
      w.dice.naturals.push(3, 9);
      expect(await lia.act(CAMPAIGN, 't', LIA, flame(GOB1))).toMatchObject({
        ok: true,
        saves: [{ tokenId: GOB1 }],
      });
    });

    test('cannot reach a creature the group does not see, or play another seat’s creature', async () => {
      const w = await liasTurn();
      const lia = w.aiAs(companionSeat('seat-lia'));
      expect(await lia.act(CAMPAIGN, 'a', LIA, weapon(SHADE))).toStrictEqual({
        ok: false,
        error: 'target_not_found',
      });
      expect(
        await w.aiAs(companionSeat('seat-other')).act(CAMPAIGN, 'c', LIA, weapon(GOB1)),
      ).toStrictEqual({ ok: false, error: 'not_your_turn' });
      expect(await lia.act(CAMPAIGN, 'd', GOB1, weapon(ARIA))).toStrictEqual({
        ok: false,
        error: 'not_your_turn',
      });
    });
  });
});

describe('joining with no combat', () => {
  test('says there is none', async () => {
    const w = world();
    const join = createCombatJoin(w.aiDeps);
    const request = { campaignId: CAMPAIGN, requestKey: KEY, tokenIds: [GOB1], surprised: [] };
    expect(await join(GM_SEAT, w.combats.campaign, request)).toStrictEqual({
      ok: false,
      error: 'no_combat',
    });
  });
});

describe('joining, as the rules see it', () => {
  const TIEBREAK_MAX = 1_000_000;

  async function spied(naturals: number[] = GOBLINS_FIRST) {
    const w = await begun(naturals);
    const seen: { ids: readonly string[]; side: string; tiebreak: number; initiative: number }[][] =
      [];
    const policy = {
      ...srdCombat,
      order: (entries: Parameters<typeof srdCombat.order>[0]) => {
        seen.push(
          entries.map(({ ids, side, tiebreak, initiative }) => ({
            ids,
            side,
            tiebreak,
            initiative,
          })),
        );
        return srdCombat.order(entries);
      },
    } as typeof srdCombat;
    const join = createCombatJoin({ ...w.aiDeps, combatFor: () => policy });
    const request = (tokenIds: string[]) => ({
      campaignId: CAMPAIGN,
      requestKey: KEY,
      tokenIds,
      surprised: [],
    });
    return { w, seen, join, request };
  }

  test('puts each new creature and each old slot to the rules as what it is: its creatures, its side and its tiebreak', async () => {
    const { w, seen, join, request } = await spied();
    w.dice.naturals.push(7);
    expect(await join(GM_SEAT, w.combats.campaign, request([SHADE]))).toMatchObject({ ok: true });
    expect(seen[0]).toStrictEqual([
      { ids: [SHADE], side: 'foe', tiebreak: 0, initiative: 7 },
      { ids: [GOB1, GOB2], side: 'foe', tiebreak: TIEBREAK_MAX + 4, initiative: 18 },
      { ids: [ORC], side: 'foe', tiebreak: TIEBREAK_MAX + 3, initiative: 10 },
      { ids: [ARIA], side: 'party', tiebreak: TIEBREAK_MAX + 2, initiative: 5 },
      { ids: [BRAN], side: 'party', tiebreak: TIEBREAK_MAX + 1, initiative: 4 },
    ]);
  });

  test('says a creature of the party joins on the side of the party', async () => {
    const { w, seen, join, request } = await spied();
    w.dice.naturals.push(7);
    await join(GM_SEAT, w.combats.campaign, request([LIA]));
    expect(seen[0]?.[0]).toMatchObject({ ids: [LIA], side: 'party' });
  });

  test('refuses the whole request when one creature is not on the board, however many are', async () => {
    const w = await begun();
    const unknown = 'a0000000-0000-4000-8000-0000000000aa';
    expect(await w.ai.start(CAMPAIGN, 'a', { tokenIds: [SHADE, unknown] })).toStrictEqual({
      ok: false,
      error: 'token_not_found',
    });
    expect(w.combats.combat?.combatants).toHaveLength(5);
  });

  test('refuses when only one of the creatures has fallen, or when one has died', async () => {
    const w = await begun();
    w.token(SHADE).hpCurrent = 0;
    expect(await w.ai.start(CAMPAIGN, 'a', { tokenIds: [LIA, SHADE] })).toStrictEqual({
      ok: false,
      error: 'token_down',
    });
    Object.assign(w.token(LIA), {
      hpCurrent: 0,
      deathSaves: { successes: 0, failures: 3, stable: false },
    });
    expect(await w.ai.start(CAMPAIGN, 'b', { tokenIds: [LIA] })).toStrictEqual({
      ok: false,
      error: 'token_down',
    });
  });

  test('takes a creature that makes the order exactly as long as it may be, and refuses one more', async () => {
    const w = await begun();
    const combat = w.combats.combat as { combatants: unknown[] };
    const rows = [...combat.combatants];
    const fill = (length: number) =>
      Array.from({ length }, (_, n) => rows[n % rows.length] as object);
    combat.combatants = fill(MAX_COMBATANTS);
    expect(await w.ai.start(CAMPAIGN, 'a', { tokenIds: [SHADE] })).toStrictEqual({
      ok: false,
      error: 'too_many_groups',
    });
    combat.combatants = fill(MAX_COMBATANTS - 1);
    w.dice.naturals.push(5);
    expect(await w.ai.start(CAMPAIGN, 'b', { tokenIds: [SHADE] })).toMatchObject({ ok: true });
  });
});

describe('settling', () => {
  test('leaves the turn where it is when its creatures can act', async () => {
    const w = await begun();
    expect(await w.ai.settle(CAMPAIGN, 'settle-1')).toMatchObject({ ok: true, ended: false });
    expect(w.combats.combat).toMatchObject({ round: 1, position: 1 });
  });
});

describe('passing the turn', () => {
  const turnOfWorld = (w: Awaited<ReturnType<typeof begun>>, over: object = {}) => ({
    combatId: w.combats.combat?.id as string,
    round: 1,
    position: 1,
    ...over,
  });

  test('passes the turn it is told is over, to the next slot that can act', async () => {
    const w = await begun();
    expect(await w.ai.endTurn(CAMPAIGN, 'end-1', turnOfWorld(w))).toMatchObject({
      ok: true,
      ended: false,
      round: 1,
      position: 2,
    });
    expect(w.combats.combat).toMatchObject({ round: 1, position: 2 });
  });

  describe('with a foe that has come into sight', () => {
    const inSight = async (gmMode: 'ia' | 'copiloto' = 'ia') => {
      const w = await begun();
      w.combats.campaign.gmMode = gmMode;
      Object.assign(w.token(SHADE), { visibleToParty: true, hidden: false });
      return w;
    };
    const order = (w: Awaited<ReturnType<typeof begun>>) =>
      w.combats.combat?.combatants.map(({ tokenId }) => tokenId);

    test('gives it its place in the order before the turn passes', async () => {
      const w = await inSight();
      w.dice.naturals.push(18);
      expect(await w.ai.endTurn(CAMPAIGN, 'end-1', turnOfWorld(w))).toMatchObject({
        ok: true,
        round: 1,
        position: 2,
      });
      expect(order(w)).toStrictEqual([GOB1, GOB2, SHADE, ORC, ARIA, BRAN]);
    });

    test('passes to it when it comes after the last one', async () => {
      const w = await inSight();
      (w.combats.combat as { position: number }).position = 4;
      w.dice.naturals.push(1);
      expect(await w.ai.endTurn(CAMPAIGN, 'end-1', turnOfWorld(w, { position: 4 }))).toMatchObject({
        round: 1,
        position: 5,
      });
      expect(order(w)?.at(-1)).toBe(SHADE);
    });

    test('rolls for it under the key of the turn that passes', async () => {
      const keys = await Promise.all(
        ['end-1', 'end-2'].map(async (key) => {
          const w = await inSight();
          w.dice.naturals.push(18);
          await w.ai.endTurn(CAMPAIGN, key, turnOfWorld(w));
          return w.dice.requests.at(-1)?.requestKey;
        }),
      );
      expect(new Set(keys).size).toBe(2);
    });

    test('looks for nobody to add when there is no such foe', async () => {
      const w = await begun();
      const asked: string[] = [];
      const { current } = w.combats;
      w.combats.current = async (id) => {
        asked.push(id);
        return current(id);
      };
      await w.ai.endTurn(CAMPAIGN, 'end-1', turnOfWorld(w));
      const alone = asked.length;
      Object.assign(w.token(SHADE), { visibleToParty: true, hidden: false });
      w.dice.naturals.push(18);
      await w.ai.endTurn(CAMPAIGN, 'end-2', turnOfWorld(w, { position: 2 }));
      expect(asked.length - alone).toBeGreaterThan(alone);
    });

    test('leaves the order as it is when a person runs the table, or the turn has moved', async () => {
      const copilot = await inSight('copiloto');
      await copilot.ai.endTurn(CAMPAIGN, 'end-1', turnOfWorld(copilot));
      expect(order(copilot)).not.toContain(SHADE);
      const moved = await inSight();
      await moved.ai.endTurn(CAMPAIGN, 'end-1', turnOfWorld(moved, { round: 2 }));
      expect(order(moved)).not.toContain(SHADE);
    });

    test('passes the turn all the same when it cannot join', async () => {
      const w = await inSight();
      w.dice.failNext('rate_limited');
      expect(await w.ai.endTurn(CAMPAIGN, 'end-1', turnOfWorld(w))).toMatchObject({ position: 2 });
      expect(order(w)).not.toContain(SHADE);
    });
  });

  test('passes it once whoever asks twice', async () => {
    const w = await begun();
    const turn = turnOfWorld(w);
    await w.ai.endTurn(CAMPAIGN, 'end-1', turn);
    expect(await w.ai.endTurn(CAMPAIGN, 'end-1', turn)).toMatchObject({ round: 1, position: 2 });
    expect(w.combats.combat).toMatchObject({ round: 1, position: 2 });
  });

  test.each([
    ['another round', { round: 2 }],
    ['another combat', { combatId: 'other' }],
  ])('leaves the combat alone when the turn is of %s', async (_name, over) => {
    const w = await begun();
    expect(await w.ai.endTurn(CAMPAIGN, 'end-1', turnOfWorld(w, over))).toMatchObject({
      ok: true,
      ended: false,
      round: 1,
      position: 1,
    });
    expect(w.combats.combat).toMatchObject({ round: 1, position: 1 });
  });

  test('has nothing to pass when the combat is over, or the campaign is not known', async () => {
    const w = world();
    const turn = { combatId: 'k', round: 1, position: 1 };
    expect(await w.ai.endTurn(CAMPAIGN, 'k', turn)).toStrictEqual({ ok: true, ended: true });
    w.combats.campaign.profileId = 'house';
    expect(await w.ai.endTurn(CAMPAIGN, 'k', turn)).toStrictEqual({
      ok: false,
      error: 'campaign_not_found',
    });
  });
});

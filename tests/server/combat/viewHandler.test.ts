import { describe, expect, test } from 'vitest';
import type { ClassFeature, ClassFeatureId } from '../../../src/domain/character/ClassFeatures';
import { goblin } from './fight';
import {
  ANA,
  ARIA,
  BEN,
  BRAN,
  CAMPAIGN,
  cast,
  GM,
  GOB1,
  GOB2,
  KEY,
  LIA,
  ORC,
  SHADE,
  world,
} from './world';

const PERSON = 'd0000000-0000-4000-8000-000000000009';
const OUTSIDER = 'd0000000-0000-4000-8000-0000000000aa';

const ALL = [ARIA, BRAN, GOB1, GOB2, ORC, SHADE, LIA];

const UNSPENT = {
  movementFeet: 30,
  movementLeftFeet: 30,
  action: true,
  bonus: true,
  reaction: true,
  holdReaction: false,
  threats: [],
  attacksLeft: 1,
};

/** Aria (1), the shade (2), the goblins (3), the orc (4), Lia (5) and Bran (6). */
async function fight(options: Parameters<typeof world>[0] = {}) {
  const w = world({ naturals: [20, 8, 15, 12, 18, 10], ...options });
  const reply = await w.start(GM, { campaignId: CAMPAIGN, requestKey: KEY, tokenIds: ALL });
  expect(reply.ok).toBe(true);
  const look = (user: string, viewer?: string) =>
    w.view(user, { campaignId: CAMPAIGN, ...(viewer === undefined ? {} : { viewer }) });
  return { ...w, look };
}

const entry = (reply: Awaited<ReturnType<ReturnType<typeof world>['view']>>, position: number) => {
  if (!reply.ok || !reply.combat) throw new Error('no view');
  return reply.combat.entries.find((one) => one.position === position);
};

const counted = (id: ClassFeatureId, economy: ClassFeature['economy'], max: number) => ({
  id,
  economy,
  counter: { id, max, onShortRest: 1 },
});

describe('the view of a combat', () => {
  test('refuses what is not a request, a stranger and a player who asks as someone else', async () => {
    const w = await fight();
    expect(await w.view(GM, { campaignId: 'no' })).toStrictEqual({
      ok: false,
      error: 'invalid_request',
    });
    expect(await w.look('stranger')).toStrictEqual({ ok: false, error: 'campaign_not_found' });
    expect(await w.look(ANA, 'gm')).toStrictEqual({ ok: false, error: 'forbidden' });
    expect(await w.look(ANA, PERSON)).toStrictEqual({ ok: false, error: 'forbidden' });
  });

  test('lets the game master ask as a player or as a seat holder, and no one else', async () => {
    const w = await fight();
    expect(await w.look(GM, OUTSIDER)).toStrictEqual({ ok: false, error: 'player_not_found' });
    w.boards.setRole(PERSON, 'player');
    expect((await w.look(GM, PERSON)).ok).toBe(true);
    w.boards.seat(OUTSIDER);
    expect((await w.look(GM, OUTSIDER)).ok).toBe(true);
  });

  test('is empty when there is no combat', async () => {
    const w = world();
    expect(await w.view(ANA, { campaignId: CAMPAIGN })).toStrictEqual({ ok: true, combat: null });
  });

  test('cannot be told when the rules or the board are not there', async () => {
    const w = await fight();
    w.combats.campaign.profileId = 'house';
    expect(await w.look(GM)).toStrictEqual({ ok: false, error: 'unavailable' });
    w.combats.campaign.profileId = 'srd-5.2';
    (w.combats.combat as { boardId: string }).boardId = 'b0000000-0000-4000-8000-0000000000ee';
    expect(await w.look(GM)).toStrictEqual({ ok: false, error: 'unavailable' });
    w.combats.campaignOf = async () => null;
    expect(await w.look(GM)).toStrictEqual({ ok: false, error: 'unavailable' });
  });

  test('tells the group only what it sees, and a bare slot for the rest', async () => {
    const w = await fight({
      tokens: cast().map((token) =>
        token.id === SHADE ? { ...token, visibleToParty: false } : token,
      ),
    });
    const reply = await w.look(ANA);
    expect(entry(reply, 2)).toStrictEqual({
      position: 2,
      initiative: null,
      current: false,
      label: null,
      side: null,
      tokenIds: [],
      count: 0,
      mine: false,
      controller: null,
    });
    const told = JSON.stringify(reply);
    expect(told).not.toContain(SHADE);
    expect(told).not.toContain('Sombra');
    expect(told).not.toContain('shadow');
    expect(entry(reply, 3)).toMatchObject({
      label: 'Goblin',
      side: 'foe',
      count: 2,
      tokenIds: [GOB1, GOB2],
      initiative: 15,
    });
  });

  test('counts only the ones of a group it sees', async () => {
    const w = await fight({
      tokens: cast().map((token) =>
        token.id === GOB2 ? { ...token, visibleToParty: false } : token,
      ),
    });
    const reply = await w.look(ANA);
    expect(entry(reply, 3)).toMatchObject({ count: 1, tokenIds: [GOB1] });
    expect(JSON.stringify(reply)).not.toContain(GOB2);
    expect(entry(await w.look(GM, 'gm'), 3)).toMatchObject({ count: 2 });
  });

  test('gives what is left of a turn only to its owner and to the game master', async () => {
    const w = await fight();
    w.fighters.fighters.set(ARIA, {
      initiativeModifier: 0,
      attacksPerAction: 2,
      features: [
        { ...counted('second-wind', 'bonus', 3), spent: 1 },
        { ...counted('action-surge', 'none', 1), spent: 2 },
        { id: 'bonus-dash', economy: 'bonus', counter: null, spent: 0 },
        { ...counted('cure-poison', 'bonus', 15), cost: 5, spent: 7 },
      ],
    });
    const row = w.combats.combat?.combatants.find(({ tokenId }) => tokenId === ARIA) as NonNullable<
      typeof w.combats.combat
    >['combatants'][number];
    Object.assign(row, { movedFeet: 10, dashes: 1, attacksMade: 1, bonusUsed: true });
    const own = entry(await w.look(ANA), 1);
    expect(own).toMatchObject({
      mine: true,
      resources: {
        movementFeet: 60,
        movementLeftFeet: 50,
        action: true,
        bonus: false,
        reaction: true,
        holdReaction: false,
        attacksLeft: 1,
        features: [
          { id: 'second-wind', economy: 'bonus', uses: { left: 2, max: 3 } },
          { id: 'action-surge', economy: 'none', uses: { left: 0, max: 1 } },
          { id: 'bonus-dash', economy: 'bonus', uses: null },
          { id: 'cure-poison', economy: 'bonus', uses: { left: 1, max: 3 } },
        ],
      },
    });
    expect(entry(await w.look(BEN), 1)).toMatchObject({ mine: false });
    expect(entry(await w.look(BEN), 1)).not.toHaveProperty('resources');
    expect(entry(await w.look(BEN), 6)).toHaveProperty('resources');
    expect(entry(await w.look(ANA), 3)).not.toHaveProperty('resources');
    expect(entry(await w.look(GM, 'gm'), 1)).toHaveProperty('resources');
    expect(entry(await w.look(GM, 'party'), 1)).not.toHaveProperty('resources');
    expect(entry(await w.look(GM, 'party'), 5)).toMatchObject({ mine: true });
    expect(entry(await w.look(GM, 'party'), 5)).toHaveProperty('resources');
  });

  test('offers a Reckless Attack only until the first attack of the turn', async () => {
    const w = await fight();
    w.fighters.fighters.set(ARIA, {
      initiativeModifier: 0,
      attacksPerAction: 2,
      features: [{ id: 'reckless-attack', economy: 'none', counter: null, spent: 0 }],
    });
    const offered = async () => entry(await w.look(ANA), 1);
    const ids = [{ id: 'reckless-attack', economy: 'none', uses: null }];
    expect(await offered()).toMatchObject({ resources: { features: ids } });
    const row = w.combats.combat?.combatants.find(({ tokenId }) => tokenId === ARIA);
    Object.assign(row as object, { attacksMade: 1 });
    expect(await offered()).toMatchObject({ resources: { features: [] } });
  });

  test('offers the strikes of a flurry only once it has begun, with how many are left', async () => {
    const w = await fight();
    const strike = { weaponId: 'unarmed-strike', times: 3 };
    w.fighters.fighters.set(ARIA, {
      initiativeModifier: 0,
      attacksPerAction: 1,
      features: [{ id: 'flurry-strike', economy: 'none', counter: null, strike, spent: 0 }],
    });
    const row = w.combats.combat?.combatants.find(({ tokenId }) => tokenId === ARIA);
    const havingMade = async (made: number) => {
      Object.assign(row as object, { marks: Array.from({ length: made }, () => 'flurry') });
      const own = entry(await w.look(ANA), 1) as { resources: { features: unknown } };
      return own.resources.features;
    };
    expect(await havingMade(0)).toStrictEqual([]);
    const left = { id: 'flurry-strike', economy: 'none', uses: { left: 2, max: 3 } };
    expect(await havingMade(1)).toStrictEqual([left]);
    expect(await havingMade(3)).toStrictEqual([]);
  });

  test('says what each creature of a slot has left, and only those the viewer sees', async () => {
    const w = await fight();
    const rows = w.combats.combat?.combatants ?? [];
    for (const row of rows) if (row.tokenId === GOB2) row.actionUsed = true;
    w.fighters.fighters.set(GOB2, { initiativeModifier: 0, attacksPerAction: 2 });
    expect(entry(await w.look(GM, 'gm'), 3)).toMatchObject({
      resources: UNSPENT,
      creatures: [
        { tokenId: GOB1, resources: UNSPENT },
        { tokenId: GOB2, resources: { ...UNSPENT, action: false, attacksLeft: 0 } },
      ],
    });
    for (const row of rows) if (row.tokenId === SHADE) row.position = 1;
    w.token(SHADE).visibleToParty = false;
    expect(entry(await w.look(ANA), 1)?.creatures?.map(({ tokenId }) => tokenId)).toStrictEqual([
      ARIA,
    ]);
    expect(entry(await w.look(ANA), 3)).not.toHaveProperty('creatures');
  });

  test('measures the attacks and the movement a creature has with the rules of its state', async () => {
    const w = await fight();
    w.fighters.fighters.set(ARIA, { initiativeModifier: 0, attacksPerAction: 3 });
    const row = w.combats.combat?.combatants.find(({ tokenId }) => tokenId === ARIA) as NonNullable<
      typeof w.combats.combat
    >['combatants'][number];
    const resources = async () => entry(await w.look(ANA), 1)?.resources;
    expect(await resources()).toMatchObject({ attacksLeft: 3 });
    Object.assign(row, { actionUsed: true });
    expect(await resources()).toMatchObject({ attacksLeft: 0, action: false });
    Object.assign(row, { attacksMade: 2 });
    expect(await resources()).toMatchObject({ attacksLeft: 1 });
    Object.assign(row, { attacksMade: 5 });
    expect(await resources()).toMatchObject({ attacksLeft: 0 });
    Object.assign(row, { movedFeet: 100, reactionUsed: true });
    expect(await resources()).toMatchObject({ movementLeftFeet: 0, reaction: false });
    Object.assign(row, { holdReaction: true });
    expect(await resources()).toMatchObject({ holdReaction: true });
    w.token(ARIA).conditions = ['stunned'];
    expect(await resources()).toMatchObject({
      action: false,
      bonus: false,
      reaction: false,
      attacksLeft: 0,
    });
    w.token(ARIA).conditions = ['grappled'];
    w.token(ARIA).exhaustion = 1;
    expect(await resources()).toMatchObject({ movementFeet: 0 });
  });

  test('leaves out what the fighters do not know and counts one attack', async () => {
    const w = await fight();
    w.fighters.of = async () => new Map();
    expect(entry(await w.look(ANA), 1)?.resources).toMatchObject({ attacksLeft: 1 });
  });

  test('calls a slot its own when any creature of it is, and asks the rules only about what it sees', async () => {
    const w = await fight();
    const order = w.combats.combat?.combatants ?? [];
    for (const row of order) if (row.tokenId === BRAN) row.position = 1;
    const asked: string[] = [];
    const of = w.fighters.of;
    w.fighters.of = async (profileId, tokens) => {
      asked.push(...tokens.map(({ id }) => id));
      return of(profileId, tokens);
    };
    expect(entry(await w.look(BEN), 1)).toMatchObject({ mine: true, count: 2 });
    expect(asked).toStrictEqual([ARIA, BRAN, GOB1, GOB2, ORC, LIA]);
    expect(asked).not.toContain(SHADE);
  });

  describe('the creatures that would attack one that walks away', () => {
    const armed = async () => {
      const w = await fight();
      for (const id of [GOB1, GOB2, SHADE]) w.fighters.fighters.set(id, goblin);
      const threats = async (user: string, viewer?: string) =>
        entry(await w.look(user, viewer), 1)?.resources?.threats;
      return { ...w, threats };
    };
    const row = (w: Awaited<ReturnType<typeof armed>>, id: string) =>
      w.combats.combat?.combatants.find(({ tokenId }) => tokenId === id) as NonNullable<
        typeof w.combats.combat
      >['combatants'][number];

    test('are told to the one who plays the walker, only of the creatures the group sees', async () => {
      const w = await armed();
      expect(await w.threats(ANA)).toStrictEqual([
        { tokenId: GOB1, reachFeet: 5 },
        { tokenId: GOB2, reachFeet: 5 },
      ]);
    });

    test('are all of them to the game master, who sees the one hidden too', async () => {
      const w = await armed();
      const told = (await w.threats(GM, 'gm'))?.map(({ tokenId }) => tokenId);
      expect(told?.slice().sort()).toStrictEqual([GOB1, GOB2, SHADE].sort());
    });

    test('leave out the one that holds its reaction, has spent it or cannot act', async () => {
      const w = await armed();
      row(w, GOB1).holdReaction = true;
      row(w, GOB2).reactionUsed = true;
      expect(await w.threats(ANA)).toStrictEqual([]);
      row(w, GOB1).holdReaction = false;
      w.token(GOB1).conditions = ['stunned'];
      expect(await w.threats(ANA)).toStrictEqual([]);
      w.token(GOB1).conditions = [];
      expect(await w.threats(ANA)).toStrictEqual([{ tokenId: GOB1, reachFeet: 5 }]);
    });

    test('are none for a walker that disengaged, and none of a creature without a melee attack', async () => {
      const w = await armed();
      w.fighters.fighters.set(GOB2, { ...goblin, attacks: [] });
      expect(await w.threats(ANA)).toStrictEqual([{ tokenId: GOB1, reachFeet: 5 }]);
      row(w, ARIA).disengaged = true;
      expect(await w.threats(ANA)).toStrictEqual([]);
    });
  });
});

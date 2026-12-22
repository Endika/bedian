import { describe, expect, test } from 'vitest';
import type { BoardToken } from '../../../src/domain/board/BoardToken';
import type { CombatBrief } from '../../../src/domain/combat/CombatBrief';
import { srdCombat } from '../../../src/domain/mechanics/srd/srdCombat';
import {
  type CombatLens,
  createCombatReader,
  MAX_SIGHTS,
} from '../../../src/server/combat/sceneReader';
import { boardToken, walledAcross } from '../board/boardFixtures';
import { ARIA, BRAN, CAMPAIGN, cast, GM, GOB1, GOB2, KEY, LIA, ORC, SHADE, world } from './world';

const ALL = [ARIA, BRAN, GOB1, GOB2, ORC, SHADE, LIA];

/** The tokens at the cells given, and the rest hidden in a corner, so that they are seen by no one. */
const placed = (at: Record<string, [number, number]>): BoardToken[] =>
  cast().map((token) => {
    const cell = at[token.id];
    return cell ? { ...token, x: cell[0], y: cell[1] } : { ...token, x: 7, y: 7, hidden: true };
  });

/** Aria (1), the shade (2), the goblins (3), the orc (4), Lia (5) and Bran (6), as in the view. */
async function fight(tokens: BoardToken[] = cast()) {
  const w = world({ naturals: [20, 8, 15, 12, 18, 10, 9, 9, 9, 9, 9, 9], tokens });
  w.combats.campaign.ownerId = GM;
  const started = await w.start(GM, { campaignId: CAMPAIGN, requestKey: KEY, tokenIds: ALL });
  expect(started.ok).toBe(true);
  const reader = createCombatReader({
    view: w.view,
    store: w.boards,
    combats: w.combats,
    fighters: w.fighters,
    combatFor: (profileId) => (profileId === 'srd-5.2' ? srdCombat : null),
  });
  const read = (lens: CombatLens) => reader.read(CAMPAIGN, lens);
  const turnTo = (tokenId: string) => {
    const combat = w.combats.combat as {
      position: number;
      combatants: { tokenId: string; position: number }[];
    };
    combat.position = (
      combat.combatants.find((row) => row.tokenId === tokenId) as { position: number }
    ).position;
  };
  return { ...w, reader, read, turnTo };
}

const brief = (value: CombatBrief | null): CombatBrief => {
  if (!value) throw new Error('no combat');
  return value;
};

const claws = {
  source: 'entry' as const,
  id: 'Garras',
  name: 'Garras',
  bonus: 4,
  reachFeet: 5,
  normalFeet: null,
  longFeet: null,
  damage: [{ dice: '1d6+2', damageTypeId: 'slashing' }],
};

describe('the combat as the game master reads it', () => {
  test('is none when there is no combat', async () => {
    const w = world();
    w.combats.campaign.ownerId = GM;
    const reader = createCombatReader({
      view: w.view,
      store: w.boards,
      combats: w.combats,
      fighters: w.fighters,
      combatFor: () => srdCombat,
    });
    expect(await reader.read(CAMPAIGN, 'gm')).toBeNull();
    expect(await reader.read(CAMPAIGN, 'party')).toBeNull();
  });

  test('tells the truth of the order, hidden creatures included', async () => {
    const w = await fight();
    expect(brief(await w.read('gm'))).toMatchObject({
      round: 1,
      slots: [
        { position: 1, name: 'Aria', side: 'party', count: 1, current: true },
        { position: 2, name: 'Sombra', side: 'foe', count: 1, current: false },
        { position: 3, name: 'Goblin', side: 'foe', count: 2, current: false },
        { position: 4, name: 'Orco', side: 'foe', count: 1, current: false },
        { position: 5, name: 'Lia', side: 'party', count: 1, current: false },
        { position: 6, name: 'Bran', side: 'party', count: 1, current: false },
      ],
    });
  });

  test('tells of each creature of the slot in turn what it has, can do and sees', async () => {
    const w = await fight(
      placed({
        [GOB1]: [2, 2],
        [GOB2]: [3, 2],
        [ARIA]: [2, 5],
        [BRAN]: [5, 5],
        [ORC]: [7, 7],
        [LIA]: [0, 7],
      }),
    );
    w.fighters.fighters.set(GOB1, {
      initiativeModifier: 0,
      attacksPerAction: 2,
      armorClass: 15,
      attacks: [claws],
      saves: [
        {
          id: 'Aliento',
          name: 'Aliento',
          abilityId: 'dex',
          dc: 13,
          damage: [{ dice: '2d6', damageTypeId: 'fire' }],
          halfOnSuccess: true,
          conditionId: 'prone',
        },
      ],
    });
    const goblin = w.token(GOB1);
    goblin.conditions = ['prone'];
    goblin.exhaustion = 2;
    w.turnTo(GOB1);
    const told = brief(await w.read('gm'));
    expect(told.slots.find(({ current }) => current)).toMatchObject({ name: 'Goblin', count: 2 });
    expect(told.creatures.map(({ tokenId }) => tokenId)).toStrictEqual([GOB1, GOB2]);
    expect(told.creatures[0]).toStrictEqual({
      tokenId: GOB1,
      name: 'Goblin',
      hitPoints: { current: 7, max: 7 },
      armorClass: 15,
      conditions: ['prone', 'exhaustion 2'],
      resources: {
        movementFeet: 20,
        movementLeftFeet: 20,
        action: true,
        bonus: true,
        reaction: true,
        holdReaction: false,
        attacksLeft: 2,
      },
      attacks: [claws],
      saves: [
        {
          name: 'Aliento',
          abilityId: 'dex',
          dc: 13,
          damage: [{ dice: '2d6', damageTypeId: 'fire' }],
          halfOnSuccess: true,
        },
      ],
      sees: [
        { tokenId: ARIA, name: 'Aria', feet: 15 },
        { tokenId: BRAN, name: 'Bran', feet: 15 },
        { tokenId: LIA, name: 'Lia', feet: 25 },
      ],
    });
  });

  test('tells a plain creature with no hit points, no armour class and no attacks', async () => {
    const w = await fight(
      cast().map((token) =>
        token.id === GOB1 ? { ...token, hpCurrent: null, hpMax: null } : token,
      ),
    );
    w.turnTo(GOB1);
    expect(brief(await w.read('gm')).creatures[0]).toMatchObject({
      hitPoints: null,
      armorClass: null,
      conditions: [],
      attacks: [],
      saves: [],
    });
  });

  test('tells hit points only when it has both what is left and the most', async () => {
    const half = (overrides: Partial<BoardToken>) =>
      cast().map((token) => (token.id === GOB1 ? { ...token, ...overrides } : token));
    for (const overrides of [{ hpCurrent: null }, { hpMax: null }]) {
      const w = await fight(half(overrides));
      w.turnTo(GOB1);
      expect(brief(await w.read('gm')).creatures[0]?.hitPoints).toBeNull();
    }
  });

  test('tells the truth of a disguise: a foe is a foe, by its own name', async () => {
    const tokens = placed({ [ARIA]: [0, 0], [GOB1]: [2, 0] }).map((token) =>
      token.id === GOB1
        ? { ...token, cover: { label: 'Mercader', side: 'neutral' as const, portrait: null } }
        : token,
    );
    const w = await fight(tokens);
    expect(brief(await w.read('gm')).creatures[0]?.sees).toStrictEqual([
      { tokenId: GOB1, name: 'Goblin', feet: 10 },
    ]);
  });

  test('lists what a creature sees nearest first, at most five, never itself, its own side, a creature down, a copy, the scenery or a hidden one', async () => {
    const extra = (id: string, x: number, overrides: Partial<BoardToken> = {}): BoardToken =>
      boardToken({
        id,
        side: 'party',
        ownerId: 'u9',
        x,
        y: 0,
        label: id,
        hpCurrent: 5,
        hpMax: 5,
        ...overrides,
      });
    const crowd = [
      ...placed({
        [ARIA]: [9, 0],
        [BRAN]: [8, 0],
        [LIA]: [7, 0],
        [GOB1]: [0, 0],
        [ORC]: [1, 0],
        [GOB2]: [2, 0],
        [SHADE]: [3, 0],
      }),
      extra('a0000000-0000-4000-8000-0000000000a1', 4),
      extra('a0000000-0000-4000-8000-0000000000a2', 5),
      extra('a0000000-0000-4000-8000-0000000000a3', 6),
      extra('a0000000-0000-4000-8000-0000000000a4', 3, { hidden: true }),
      extra('a0000000-0000-4000-8000-0000000000a5', 2, { hpCurrent: 0 }),
      extra('a0000000-0000-4000-8000-0000000000a6', 1, { copyOf: ARIA }),
      extra('a0000000-0000-4000-8000-0000000000a7', 1, { side: 'ambient' }),
    ];
    const w = await fight(crowd);
    w.turnTo(GOB1);
    const sees = brief(await w.read('gm')).creatures[0]?.sees ?? [];
    expect(sees.map(({ tokenId, feet }) => [tokenId.slice(-2), feet])).toStrictEqual([
      ['a1', 20],
      ['a2', 25],
      ['a3', 30],
      ['07', 35],
      ['02', 40],
    ]);
    expect(sees).toHaveLength(MAX_SIGHTS);
  });

  test('breaks a tie of distance by the id', async () => {
    const w = await fight(
      placed({ [GOB1]: [0, 0], [ARIA]: [2, 0], [BRAN]: [0, 2], [LIA]: [2, 2] }).reverse(),
    );
    w.turnTo(GOB1);
    const sees =
      brief(await w.read('gm')).creatures.find(({ tokenId }) => tokenId === GOB1)?.sees ?? [];
    expect(sees.map(({ tokenId }) => tokenId)).toStrictEqual([ARIA, BRAN, LIA]);
  });

  test('does not see across a wall', async () => {
    const w = await fight(
      placed({ [GOB1]: [1, 1], [GOB2]: [1, 0], [ARIA]: [1, 4], [BRAN]: [6, 1], [LIA]: [6, 6] }),
    );
    w.boards.board.map = walledAcross();
    w.turnTo(GOB1);
    const sees = brief(await w.read('gm')).creatures[0]?.sees ?? [];
    expect(sees.map(({ tokenId }) => tokenId)).toStrictEqual([BRAN]);
  });

  test('tells a character of the party of the foes it sees, never of one that is hidden', async () => {
    const w = await fight(
      placed({ [ARIA]: [0, 0], [GOB1]: [2, 0], [GOB2]: [3, 0], [ORC]: [4, 0], [SHADE]: [1, 0] }),
    );
    const told = brief(await w.read('gm'));
    expect(told.creatures.map(({ tokenId }) => tokenId)).toStrictEqual([ARIA]);
    expect(told.creatures[0]?.sees.map(({ tokenId }) => tokenId)).toStrictEqual([GOB1, GOB2, ORC]);
  });

  test('tells of no creature when the slot in turn has no creature left on the board', async () => {
    const w = await fight();
    w.boards.board.tokens = w.boards.board.tokens.filter(({ id }) => id !== ARIA);
    expect(brief(await w.read('gm'))).toMatchObject({ creatures: [] });
  });
});

describe('the combat as a companion reads it', () => {
  const secrets = (told: CombatBrief | null) => JSON.stringify(told);

  test('is the order the party sees, and a bare slot for what it does not see', async () => {
    const w = await fight();
    expect(brief(await w.read('party')).slots).toStrictEqual([
      { position: 1, name: 'Aria', side: 'party', count: 1, current: true },
      { position: 2, name: null, side: null, count: 0, current: false },
      { position: 3, name: 'Goblin', side: 'foe', count: 2, current: false },
      { position: 4, name: 'Orco', side: 'foe', count: 1, current: false },
      { position: 5, name: 'Lia', side: 'party', count: 1, current: false },
      { position: 6, name: 'Bran', side: 'party', count: 1, current: false },
    ]);
    const told = secrets(await w.read('party'));
    expect(told).not.toContain(SHADE);
    expect(told).not.toContain('Sombra');
    expect(told).not.toContain('shadow');
  });

  test('never tells the armour class, the hit points or the attacks of a foe, on its turn or not', async () => {
    const w = await fight();
    for (const id of [GOB1, GOB2, ORC, SHADE]) {
      w.fighters.fighters.set(id, {
        initiativeModifier: 0,
        attacksPerAction: 1,
        armorClass: 17,
        attacks: [claws],
      });
    }
    for (const id of [ARIA, SHADE, GOB1, ORC]) {
      w.turnTo(id);
      const told = brief(await w.read('party'));
      expect(
        told.creatures.filter(({ tokenId }) => [GOB1, GOB2, ORC, SHADE].includes(tokenId)),
      ).toStrictEqual([]);
      expect(secrets(told)).not.toContain('"armorClass":17');
      expect(secrets(told)).not.toContain('Garras');
    }
  });

  test('tells of its own character on its turn, what it can do and the foes it sees', async () => {
    const w = await fight(
      placed({ [LIA]: [2, 2], [GOB1]: [4, 2], [GOB2]: [2, 5], [ORC]: [5, 5], [SHADE]: [3, 2] }),
    );
    w.fighters.fighters.set(LIA, {
      initiativeModifier: 0,
      attacksPerAction: 1,
      armorClass: 14,
      attacks: [{ ...claws, source: 'weapon', id: 'club', name: 'Maza' }],
    });
    w.turnTo(LIA);
    const told = brief(await w.read('party'));
    expect(told.creatures).toStrictEqual([
      {
        tokenId: LIA,
        name: 'Lia',
        hitPoints: { current: 9, max: 9 },
        armorClass: 14,
        conditions: [],
        resources: expect.objectContaining({ movementLeftFeet: 30, action: true }),
        attacks: [{ ...claws, source: 'weapon', id: 'club', name: 'Maza' }],
        saves: [],
        sees: [
          { tokenId: GOB1, name: 'Goblin', feet: 10 },
          { tokenId: GOB2, name: 'Goblin', feet: 15 },
          { tokenId: ORC, name: 'Orco', feet: 15 },
        ],
      },
    ]);
    expect(secrets(told)).not.toContain(SHADE);
  });

  test('does not tell of a creature that is hidden or that the party does not see, even the nearest', async () => {
    const tokens = placed({ [LIA]: [0, 0], [SHADE]: [1, 0], [GOB1]: [5, 5], [GOB2]: [2, 0] }).map(
      (token) => (token.id === GOB2 ? { ...token, hidden: false, visibleToParty: false } : token),
    );
    const w = await fight(tokens);
    w.turnTo(LIA);
    const sees = brief(await w.read('party')).creatures[0]?.sees.map(({ tokenId }) => tokenId);
    expect(sees).toStrictEqual([GOB1]);
  });

  test('tells a disguise and never what is under it', async () => {
    const tokens = placed({ [LIA]: [0, 0], [GOB1]: [2, 0], [ORC]: [4, 0] }).map((token) => {
      if (token.id === GOB1) {
        return {
          ...token,
          label: 'Goblin real',
          cover: { label: 'Mercader', side: 'neutral' as const, portrait: null },
        };
      }
      if (token.id === ORC) {
        return {
          ...token,
          label: 'Orco real',
          cover: { label: 'Guardia', side: 'foe' as const, portrait: null },
        };
      }
      return token;
    });
    const w = await fight(tokens);
    w.turnTo(LIA);
    const told = brief(await w.read('party'));
    expect(told.slots.map(({ name, side }) => [name, side])).toContainEqual([
      'Mercader',
      'neutral',
    ]);
    expect(told.slots.map(({ name, side }) => [name, side])).toContainEqual(['Guardia', 'foe']);
    expect(told.creatures[0]?.sees).toStrictEqual([{ tokenId: ORC, name: 'Guardia', feet: 20 }]);
    const text = secrets(told);
    expect(text).not.toContain('real');
    expect(text).not.toContain('"Goblin"');
    expect(text).not.toContain('"Orco"');
  });

  test('does not detail a foe that wears the face of an ally on its own turn', async () => {
    const tokens = placed({ [LIA]: [0, 0], [GOB1]: [2, 0] }).map((token) =>
      token.id === GOB1
        ? {
            ...token,
            characterId: 'ch-mimic',
            label: 'Mímico',
            cover: { label: 'Aliado', side: 'neutral' as const, portrait: null },
          }
        : token,
    );
    const w = await fight(tokens);
    w.fighters.fighters.set(GOB1, {
      initiativeModifier: 0,
      attacksPerAction: 1,
      armorClass: 19,
      attacks: [claws],
    });
    w.turnTo(GOB1);
    const told = brief(await w.read('party'));
    expect(told.creatures).toStrictEqual([]);
    expect(secrets(told)).not.toContain('19');
    expect(secrets(told)).not.toContain('Mímico');
  });

  test('does not tell of a disguised foe as hostile, as the party takes it for a friend', async () => {
    const tokens = placed({ [LIA]: [0, 0], [GOB1]: [2, 0] }).map((token) =>
      token.id === GOB1
        ? { ...token, cover: { label: 'Mercader', side: 'neutral' as const, portrait: null } }
        : token,
    );
    const w = await fight(tokens);
    w.turnTo(LIA);
    const sees = brief(await w.read('party')).creatures[0]?.sees.map(({ tokenId }) => tokenId);
    expect(sees).not.toContain(GOB1);
  });

  const COPY_1 = 'a0000000-0000-4000-8000-0000000000c1';
  const COPY_2 = 'a0000000-0000-4000-8000-0000000000c2';
  const copyOf = (id: string, x: number): BoardToken =>
    boardToken({
      id,
      side: 'foe',
      ownerId: null,
      x,
      y: 0,
      label: 'Goblin',
      copyOf: GOB1,
      hpCurrent: 7,
      hpMax: 7,
      visibleToParty: true,
    });

  test('tells of an illusory copy as of any creature, so that the real one is not known', async () => {
    const w = await fight([
      ...placed({ [LIA]: [0, 0], [GOB1]: [2, 0] }),
      copyOf(COPY_1, 3),
      copyOf(COPY_2, 4),
    ]);
    w.turnTo(LIA);
    const told = brief(await w.read('party'));
    expect(told.creatures[0]?.sees).toStrictEqual([
      { tokenId: GOB1, name: 'Goblin', feet: 10 },
      { tokenId: COPY_1, name: 'Goblin', feet: 15 },
      { tokenId: COPY_2, name: 'Goblin', feet: 20 },
    ]);
    expect(secrets(told)).not.toContain('copy');
    expect(secrets(told)).not.toContain('Copy');
  });

  test('does not let the cap on what it sees tell a copy from the real one', async () => {
    const copies = Array.from({ length: MAX_SIGHTS }, (_, index) =>
      copyOf(`a0000000-0000-4000-8000-0000000000d${index}`, index + 2),
    );
    const w = await fight([...placed({ [LIA]: [0, 0], [GOB1]: [1, 0] }), ...copies]);
    w.turnTo(LIA);
    const sees = brief(await w.read('party')).creatures[0]?.sees ?? [];
    expect(sees).toHaveLength(MAX_SIGHTS);
    expect(sees[0]?.tokenId).toBe(GOB1);
    expect(sees.slice(1).map(({ tokenId }) => tokenId)).toStrictEqual(
      copies.slice(0, MAX_SIGHTS - 1).map(({ id }) => id),
    );
  });

  test('leaves the copies out of what the game master is told of a creature that sees them', async () => {
    const w = await fight([...placed({ [ARIA]: [0, 0], [GOB1]: [2, 0] }), copyOf(COPY_1, 3)]);
    expect(
      brief(await w.read('gm')).creatures[0]?.sees.map(({ tokenId }) => tokenId),
    ).toStrictEqual([GOB1]);
  });
});

describe('a combat that cannot be read', () => {
  const stubbed = async (
    overrides: Parameters<typeof createCombatReader>[0] extends infer D ? Partial<D> : never,
  ) => {
    const w = await fight();
    const reader = createCombatReader({
      view: w.view,
      store: w.boards,
      combats: w.combats,
      fighters: w.fighters,
      combatFor: () => srdCombat,
      ...overrides,
    });
    return reader.read(CAMPAIGN, 'gm');
  };

  test('is an error, never a scene with the combat left out', async () => {
    await expect(
      stubbed({ view: async () => ({ ok: false, error: 'unavailable' }) }),
    ).rejects.toThrow('combat lookup failed');
    await expect(stubbed({ view: async () => ({ ok: true, combat: null }) })).rejects.toThrow(
      'combat lookup failed',
    );
    await expect(
      stubbed({
        view: async () => ({ ok: true, combat: { id: 'x', version: 99, round: 1, entries: [] } }),
      }),
    ).rejects.toThrow('combat lookup failed');
    await expect(stubbed({ combatFor: () => null })).rejects.toThrow('combat lookup failed');
    await expect(
      stubbed({ store: { ...world().boards, load: async () => null } as never }),
    ).rejects.toThrow('combat lookup failed');
  });

  test('reads again from the start when the combat moved between the two reads, and only then fails', async () => {
    const w = await fight();
    let calls = 0;
    const moving = (movedTimes: number) =>
      createCombatReader({
        view: async (userId, body) => {
          calls++;
          const told = await w.view(userId, body);
          return calls <= movedTimes && told.ok && told.combat
            ? { ok: true, combat: { ...told.combat, version: 99 } }
            : told;
        },
        store: w.boards,
        combats: w.combats,
        fighters: w.fighters,
        combatFor: () => srdCombat,
      });
    expect((await moving(1).read(CAMPAIGN, 'gm'))?.round).toBe(1);
    expect(calls).toBe(2);
    calls = 0;
    await expect(moving(2).read(CAMPAIGN, 'gm')).rejects.toThrow('combat lookup failed');
    expect(calls).toBe(2);
  });

  test('reads again when the combat ended between the two reads, and tells there is none if it did', async () => {
    const w = await fight();
    let calls = 0;
    const reader = createCombatReader({
      view: async () => {
        calls++;
        w.combats.combat = null;
        return { ok: true, combat: null };
      },
      store: w.boards,
      combats: w.combats,
      fighters: w.fighters,
      combatFor: () => srdCombat,
    });
    expect(await reader.read(CAMPAIGN, 'gm')).toBeNull();
    expect(calls).toBe(1);
    expect(await reader.read(CAMPAIGN, 'party')).toBeNull();
  });

  test('is an error when the campaign is gone', async () => {
    await expect(
      stubbed({
        combats: {
          current: async () => ({ ...(await fight()).combats.combat }) as never,
          campaignOf: async () => null,
        } as never,
      }),
    ).rejects.toThrow('combat lookup failed');
  });

  test('asks the view as the owner of the campaign, for the lens it was asked', async () => {
    const asked: unknown[] = [];
    const w = await fight();
    const reader = createCombatReader({
      view: async (userId, body) => {
        asked.push([userId, body]);
        return w.view(userId, body);
      },
      store: w.boards,
      combats: w.combats,
      fighters: w.fighters,
      combatFor: () => srdCombat,
    });
    await reader.read(CAMPAIGN, 'party');
    await reader.read(CAMPAIGN, 'gm');
    expect(asked).toStrictEqual([
      [GM, { campaignId: CAMPAIGN, viewer: 'party' }],
      [GM, { campaignId: CAMPAIGN, viewer: 'gm' }],
    ]);
  });
});

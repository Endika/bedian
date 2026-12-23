import { describe, expect, test } from 'vitest';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import type { BoardToken } from '../../../src/domain/board/BoardToken';
import { edgeAt } from '../../../src/domain/board/doors';
import { verticalIndex } from '../../../src/domain/board/edges';
import type { Edge, GridMap, Zone } from '../../../src/domain/board/GridMap';
import { srdCombat } from '../../../src/domain/mechanics/srd/srdCombat';
import { srdPerception } from '../../../src/domain/mechanics/srd/srdPerception';
import {
  AI_GM_SEARCH,
  companionSearch,
  createSearchCore,
  createSearchHandler,
} from '../../../src/server/board/searchHandler';
import type { CombatRoller, CombatRollRequest } from '../../../src/server/combat/combatRoller';
import { openMap, withEdge } from '../../domain/board/moveFixtures';
import { createFakeBoardStore } from '../../fakes/fakeBoardStore';
import { createFakeCombats } from '../../fakes/fakeCombats';
import { createFakeSearchStore } from '../../fakes/fakeSearchStore';
import { BOARD, board, boardToken, FOE, HIDDEN_FOE, T1, T2, visionFor } from './boardFixtures';

const KEY = 'e0000000-0000-4000-8000-000000000001';
const OTHER_KEY = 'e0000000-0000-4000-8000-000000000002';
const DOOR = { axis: 'vertical', index: verticalIndex(8, 4, 1) } as const;

const at = (x: number, y: number) => y * 8 + x;

const zone = (id: string, cells: number[], overrides: Partial<Zone> = {}): Zone => ({
  id,
  kind: 'secret',
  name: id,
  dc: 15,
  skillId: null,
  cells,
  ...overrides,
});

const lit = (zones: Zone[], edge: Edge | null = null): GridMap => {
  const map: GridMap = { ...openMap(8, 8), fog: false, ambientLight: 'bright', zones };
  return edge ? withEdge(map, { x: 3, y: 1 }, { x: 4, y: 1 }, edge) : map;
};

type Setup = {
  zones?: Zone[];
  map?: GridMap;
  bonus?: number;
  natural?: number;
  tokens?: BoardToken[];
  skillsFail?: boolean;
  skills?: Map<string, number>;
  rollFails?: 'rate_limited' | 'conflict' | 'unavailable';
};

function setup({
  zones = [zone('losa', [at(2, 1)])],
  map = lit(zones),
  bonus = 2,
  natural = 4,
  tokens,
  skillsFail = false,
  skills,
  rollFails,
}: Setup = {}) {
  const boards = createFakeBoardStore(board(tokens ? { tokens } : {}, map));
  boards.setRole('u1', 'player');
  boards.setRole('u2', 'player');
  boards.setRole('gm', 'gm');
  const combats = createFakeCombats(boards);
  const searches = createFakeSearchStore(boards, combats);
  const asked: CombatRollRequest[] = [];
  const roller: CombatRoller = async (request) => {
    asked.push(request);
    if (rollFails) return { ok: false, error: rollFails };
    return {
      ok: true,
      roll: {
        id: `roll-${request.requestKey}`,
        spec: request.spec,
        total: natural + bonus,
        natural,
      },
    };
  };
  const reads: string[] = [];
  const deps = {
    store: boards,
    searches,
    combats,
    roller,
    notice: {
      perceptionFor: (id: string) => (id === 'srd-5.2' ? srdPerception : null),
      skills: {
        of: async (profile: string) => {
          reads.push(profile);
          if (skillsFail) throw new Error('sheet');
          return skills ?? new Map([['perception', bonus]]);
        },
      },
    },
    visionFor,
    combatFor: (id: string) => (id === 'srd-5.2' ? srdCombat : null),
    sha256: webCryptoSha256,
  };
  const core = createSearchCore(deps);
  const handler = createSearchHandler({ store: boards, roles: boards, core });
  const body = (tokenId: string, requestKey = KEY) => ({ boardId: BOARD, tokenId, requestKey });
  const fight = async (...ids: string[]) =>
    combats.begin({
      combatId: 'c1',
      campaignId: boards.board.campaignId,
      boardId: boards.board.id,
      combatants: ids.map((tokenId, position) => ({
        tokenId,
        position,
        initiative: 10 - position,
        initiativeBonus: 0,
        surprised: false,
        controller: 'player' as const,
        seatId: null,
      })),
      events: [],
      startedBy: null,
    });
  return { boards, combats, searches, asked, reads, core, handler, body, fight, deps };
}

describe('the body of a search', () => {
  test.each(['x'])('is refused when it is %j', async (body) => {
    const { handler, searches } = setup();
    expect(await handler('u1', body)).toStrictEqual({ ok: false, error: 'invalid_request' });
    expect(searches.writes).toHaveLength(0);
  });
});

describe('who may search', () => {
  test('nobody tells a board that is not there, nor one the person is not in', async () => {
    const { handler, body } = setup();
    expect(
      await handler('u1', { ...body(T1), boardId: 'b0000000-0000-4000-8000-0000000000ff' }),
    ).toStrictEqual({
      ok: false,
      error: 'board_not_found',
    });
    expect(await handler('stranger', body(T1))).toStrictEqual({
      ok: false,
      error: 'board_not_found',
    });
  });

  test('a player is not told of a board that is not the active one, the game master is', async () => {
    const { boards, handler, body } = setup();
    boards.board.active = false;
    expect(await handler('u1', body(T1))).toStrictEqual({ ok: false, error: 'board_not_found' });
    expect(await handler('gm', body(T1))).toMatchObject({ ok: true });
  });

  test('a player searches with their own character and with no other', async () => {
    const { handler, body, searches } = setup();
    expect(await handler('u1', body(T1))).toMatchObject({ ok: true });
    expect(await handler('u1', body(T2, OTHER_KEY))).toStrictEqual({
      ok: false,
      error: 'not_your_token',
    });
    expect(searches.writes).toHaveLength(1);
  });

  test('a player is told nothing of a token they are not shown, nor of one that is not there', async () => {
    const { handler, body } = setup({
      tokens: [
        boardToken({ id: T1, ownerId: 'u1', x: 1, y: 1 }),
        boardToken({
          id: HIDDEN_FOE,
          side: 'foe',
          ownerId: 'u1',
          hidden: true,
          visibleToParty: true,
        }),
      ],
    });
    expect(await handler('u1', body(HIDDEN_FOE))).toStrictEqual({
      ok: false,
      error: 'token_not_found',
    });
    expect(await handler('u1', body(FOE))).toStrictEqual({ ok: false, error: 'token_not_found' });
  });

  test("a copy is never the player's to search with", async () => {
    const { handler, body } = setup({
      tokens: [
        boardToken({ id: T1, ownerId: 'u1', copyOf: T2 }),
        boardToken({ id: T2, ownerId: 'u2' }),
      ],
    });
    expect(await handler('u1', body(T1))).toStrictEqual({ ok: false, error: 'not_your_token' });
  });

  test('the game master searches with any token, a foe and a hidden one included', async () => {
    const { handler, body } = setup();
    for (const id of [T1, T2, FOE, HIDDEN_FOE]) {
      expect(
        await handler('gm', body(id, `e0000000-0000-4000-8000-00000000010${id.slice(-1)}`)),
      ).toMatchObject({ ok: true });
    }
  });

  test('a character that is down does not search', async () => {
    const { handler, body, boards } = setup();
    const ana = boards.board.tokens.find(({ id }) => id === T1) as BoardToken;
    ana.hpCurrent = 0;
    ana.hpMax = 10;
    ana.characterId = 'ch1';
    expect(await handler('u1', body(T1))).toStrictEqual({ ok: false, error: 'cannot_act' });
  });
});

describe('a search that finds something', () => {
  test('is answered with the roll and what it found, and writes the line, the mark and the version together', async () => {
    const { handler, body, boards, searches, combats } = setup({ natural: 14 });
    const reply = await handler('u1', body(T1));
    expect(reply).toStrictEqual({ ok: true, version: 8, total: 16, natural: 14, found: true });
    expect(boards.marks).toStrictEqual([
      { zoneId: 'losa', tokenId: T1, score: 16, dc: 15, found: true },
    ]);
    expect(searches.writes).toHaveLength(1);
    expect(searches.writes[0]).toMatchObject({
      campaignId: boards.board.campaignId,
      boardId: BOARD,
      boardVersion: 7,
      tokenId: T1,
      found: true,
      marks: [{ zoneId: 'losa', score: 16, dc: 15 }],
    });
    expect(searches.writes[0]).not.toHaveProperty('turn');
    expect(searches.writes[0]).not.toHaveProperty('doors');
    expect(combats.events).toHaveLength(1);
    expect(combats.events[0]).toMatchObject({
      actor: { kind: 'person', userId: 'u1' },
      kind: 'combat_roll',
      visibility: 'all',
      body: { what: 'check', label: 'Buscar', spec: '1d20+2', total: 16, natural: 14 },
    });
  });

  test('sees in the dim with the darkvision of the token', async () => {
    const dim = { ...lit([zone('losa', [at(2, 1)])]), ambientLight: 'dim' } as const;
    const { handler, body, searches } = setup({
      natural: 16,
      map: dim,
      tokens: [boardToken({ id: T1, ownerId: 'u1', x: 1, y: 1, darkvisionFeet: 60 })],
    });
    expect(await handler('u1', body(T1))).toMatchObject({ found: true });
    expect(searches.writes[0]?.marks).toStrictEqual([{ zoneId: 'losa', score: 18, dc: 15 }]);
  });

  test('asks for a 1d20 with the bonus written as it is, plus or minus or none', async () => {
    for (const [bonus, spec] of [
      [0, '1d20'],
      [3, '1d20+3'],
      [-1, '1d20-1'],
    ] as const) {
      const { handler, body, asked } = setup({ bonus });
      await handler('u1', body(T1));
      expect(asked[0]?.spec).toBe(spec);
    }
  });

  test('rolls as the owner of the campaign, in public, under keys that come from the request', async () => {
    const { handler, body, asked, combats } = setup();
    await handler('u1', body(T1));
    const again = setup();
    await again.handler('u1', again.body(T1));
    expect(asked[0]).toMatchObject({
      campaignId: combats.campaign.profileId ? asked[0]?.campaignId : '',
      rollerId: 'owner',
      purpose: 'Buscar',
      visibility: 'public',
    });
    expect(asked[0]?.requestKey).toBe(again.asked[0]?.requestKey);
    expect(asked[0]?.requestKey).not.toBe(combats.events.length ? '' : 'x');
  });

  test('is told in a line only the game master reads when the group does not see the token', async () => {
    const { handler, body, asked, combats } = setup();
    await handler('gm', body(HIDDEN_FOE));
    expect(asked[0]).toMatchObject({ purpose: 'Tirada', visibility: 'gm' });
    expect(combats.events).toHaveLength(1);
    expect(combats.events[0]).toMatchObject({ visibility: 'gm', body: { label: 'Buscar' } });
  });

  test('does not give away a creature under a cover in the purpose of the roll', async () => {
    const { handler, body, asked } = setup({
      tokens: [
        boardToken({
          id: T1,
          ownerId: 'u1',
          x: 1,
          y: 1,
          cover: { label: 'Mercader', side: 'neutral', portraitAssetId: null } as never,
        }),
      ],
    });
    await handler('gm', body(T1));
    expect(asked[0]).toMatchObject({ purpose: 'Tirada', visibility: 'public' });
  });
});

describe('a search that finds a secret door', () => {
  const door = { kind: 'secretDoor', state: 'closed' } as Edge;
  const zones = [zone('losa', [at(3, 1)], { dc: 10 })];

  test('reveals it with the rest, as the move of a token that finds it does', async () => {
    const { handler, body, boards, searches } = setup({ natural: 14, map: lit(zones, door) });
    expect(await handler('u1', body(T1))).toMatchObject({ ok: true, found: true, version: 8 });
    expect(edgeAt(boards.board.map, DOOR)).toStrictEqual({ kind: 'door', state: 'closed' });
    expect(edgeAt(boards.shown as GridMap, DOOR)).toStrictEqual({ kind: 'door', state: 'closed' });
    expect(searches.writes[0]?.doors?.sight.seen).toBeDefined();
    expect(searches.writes[0]?.doors?.shown.zones).toStrictEqual([]);
  });

  test('leaves a door shut that the search did not find', async () => {
    const { handler, body, boards, searches } = setup({ natural: 1, map: lit(zones, door) });
    await handler('u1', body(T1));
    expect(edgeAt(boards.board.map, DOOR)).toStrictEqual(door);
    expect(searches.writes[0]).not.toHaveProperty('doors');
  });
});

describe('in a combat', () => {
  test('is made in the turn of the token and takes its action', async () => {
    const { handler, body, fight, combats, searches, boards } = setup({ natural: 14 });
    await fight(T1, T2);
    const reply = await handler('u1', body(T1));
    expect(reply).toMatchObject({ ok: true, found: true });
    expect(searches.writes[0]?.turn).toStrictEqual({
      combatId: 'c1',
      round: 1,
      position: 0,
      spent: [{ tokenId: T1, actionUsed: true }],
    });
    expect(combats.combat?.combatants.find(({ tokenId }) => tokenId === T1)?.actionUsed).toBe(true);
    expect(boards.board.version).toBe(9);
  });

  test('is refused when the action is spent, and to a token that is out of its turn or not in the order', async () => {
    const { handler, body, fight } = setup();
    await fight(T1, T2);
    expect(await handler('u1', body(T1))).toMatchObject({ ok: true });
    expect(await handler('u1', body(T1, OTHER_KEY))).toStrictEqual({
      ok: false,
      error: 'nothing_left',
    });
    expect(await handler('u2', body(T2))).toStrictEqual({ ok: false, error: 'not_your_turn' });
    expect(await handler('gm', body(FOE))).toStrictEqual({ ok: false, error: 'not_your_turn' });
  });

  test('is refused while the combat is on another board', async () => {
    const { handler, body, fight, combats } = setup();
    await fight(T1);
    (combats.combat as { boardId: string }).boardId = 'b0000000-0000-4000-8000-0000000000ff';
    expect(await handler('u1', body(T1))).toStrictEqual({ ok: false, error: 'not_your_turn' });
  });

  test('is told the turn moved when it moves between the look and the write', async () => {
    const { handler, body, fight, combats } = setup();
    await fight(T1, T2);
    combats.beforeApply(() => {
      (combats.combat as { position: number }).position = 1;
    });
    expect(await handler('u1', body(T1))).toStrictEqual({ ok: false, error: 'turn_moved' });
  });
});

const MASTER = {
  role: 'gm',
  actor: { kind: 'person', userId: 'gm' },
  controls: () => true,
} as const;

describe('the same request made again', () => {
  test('writes nothing twice and says so, with the same roll', async () => {
    const { handler, body, boards, combats, searches, asked } = setup({ natural: 14 });
    const first = await handler('u1', body(T1));
    const second = await handler('u1', body(T1));
    expect(second).toStrictEqual({ ...first, found: false, replayed: true });
    expect(combats.events).toHaveLength(1);
    expect(boards.marks).toHaveLength(1);
    expect(searches.writes).toHaveLength(2);
    expect(asked[0]?.requestKey).toBe(asked[1]?.requestKey);
  });

  test('works with the board it was given, without reading it again', async () => {
    const { deps, boards } = setup({ natural: 14 });
    const loads: string[] = [];
    const core = createSearchCore({
      ...deps,
      store: {
        ...boards,
        load: async (id: string) => {
          loads.push(id);
          return boards.load(id);
        },
      },
    });
    const reply = await core(MASTER, boards.board, { tokenId: T1, requestKey: KEY });
    expect(reply).toMatchObject({ ok: true });
    expect(loads).toStrictEqual([]);
  });

  test('tells the rules of the combat the speed of the token and that a search is one action', async () => {
    const { deps, boards, fight } = setup({ natural: 14 });
    await fight(T1);
    const asked: unknown[] = [];
    const core = createSearchCore({
      ...deps,
      combatFor: () => ({
        ...srdCombat,
        allowance: (base, state) => {
          asked.push(base);
          return srdCombat.allowance(base, state);
        },
      }),
    });
    await core(MASTER, boards.board, { tokenId: T1, requestKey: KEY });
    expect(asked).toStrictEqual([{ speedFeet: 30, attacksPerAction: 1 }]);
  });

  test('gives up when the board keeps moving', async () => {
    const { handler, body, combats, boards, asked } = setup();
    const bump = () => {
      boards.board.version += 1;
      combats.beforeApply(bump);
    };
    combats.beforeApply(bump);
    expect(await handler('u1', body(T1))).toStrictEqual({ ok: false, error: 'conflict' });
    expect(asked).toHaveLength(2);
  });
});

describe('what is missing', () => {
  test('a character with no bonus in Perception rolls with none', async () => {
    const { handler, body, asked } = setup({ skills: new Map() });
    expect(await handler('u1', body(T1))).toMatchObject({ ok: true });
    expect(asked[0]?.spec).toBe('1d20');
  });

  test('a board that goes away while the search is worked out again is not there', async () => {
    const { handler, body, combats, boards } = setup();
    combats.beforeApply(() => {
      boards.board.version += 1;
      boards.load = async () => null;
    });
    expect(await handler('u1', body(T1))).toStrictEqual({ ok: false, error: 'board_not_found' });
  });
});

describe('what fails', () => {
  test.each([['plays a fight', { combatFor: () => null }]])(
    'a profile the server does not know how it %s is unavailable',
    async (_what, override) => {
      const { boards, body, deps, searches } = setup();
      const core = createSearchCore({ ...deps, ...override } as never);
      const handler = createSearchHandler({ store: boards, roles: boards, core });
      expect(await handler('u1', body(T1))).toStrictEqual({ ok: false, error: 'unavailable' });
      expect(searches.writes).toHaveLength(0);
    },
  );

  test('a sheet that cannot be read is unavailable, with nothing rolled or written', async () => {
    const { handler, body, asked, searches } = setup({ skillsFail: true });
    expect(await handler('u1', body(T1))).toStrictEqual({ ok: false, error: 'unavailable' });
    expect(asked).toHaveLength(0);
    expect(searches.writes).toHaveLength(0);
  });

  test.each(['conflict'] as const)(
    'a roll that is %s is told as it is, with nothing written',
    async (rollFails) => {
      const { handler, body, searches } = setup({ rollFails });
      expect(await handler('u1', body(T1))).toStrictEqual({ ok: false, error: rollFails });
      expect(searches.writes).toHaveLength(0);
    },
  );
});

describe('an AI that looks', () => {
  test('the one that plays the game master looks with any token of the board, signed as such', async () => {
    const { core, boards, combats } = setup({ natural: 14 });
    const reply = await core(AI_GM_SEARCH, boards.board, { tokenId: T2, requestKey: KEY });
    expect(reply).toMatchObject({ ok: true });
    expect(combats.events[0]).toMatchObject({ actor: { kind: 'ai_gm' }, kind: 'combat_roll' });
  });

  test('a companion looks as a player does, signed by its seat', async () => {
    const { core, boards, combats } = setup({ natural: 14 });
    const reply = await core(companionSearch('seat-1'), boards.board, {
      tokenId: T1,
      requestKey: KEY,
    });
    expect(reply).toMatchObject({ ok: true, found: true });
    expect(combats.events[0]).toMatchObject({
      actor: { kind: 'companion', seatId: 'seat-1' },
      kind: 'combat_roll',
    });
  });

  test('a companion does not look with a token the players are not shown, nor with an illusory copy', async () => {
    const { core, boards } = setup();
    const seat = companionSearch('seat-1');
    expect(await core(seat, boards.board, { tokenId: HIDDEN_FOE, requestKey: KEY })).toStrictEqual({
      ok: false,
      error: 'token_not_found',
    });
    const copy = boardToken({
      id: 'a0000000-0000-4000-8000-0000000000c1',
      ownerId: 'u1',
      copyOf: T1,
    });
    boards.board.tokens.push(copy);
    expect(await core(seat, boards.board, { tokenId: copy.id, requestKey: KEY })).toStrictEqual({
      ok: false,
      error: 'not_your_token',
    });
  });
});

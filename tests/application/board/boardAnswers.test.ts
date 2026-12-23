import { describe, expect, test } from 'vitest';
import {
  activatedBoardFromJson,
  boardSummariesFromRows,
  createdBoardFromJson,
  doorAnswerFromJson,
  edgesAnswerFromJson,
  fogAnswerFromJson,
  gatheredPartyFromJson,
  moveAnswerFromJson,
  placeAnswerFromJson,
  routeAnswerFromJson,
  searchAnswerFromJson,
  secretActAnswerFromJson,
  secretsAnswerFromJson,
  tokensAnswerFromJson,
  tokensMadeFromJson,
  transferredGroupFromJson,
  viewAnswerFromJson,
  wentToMapFromJson,
} from '../../../src/application/board/boardAnswers';
import { encodeFog } from '../../../src/application/board/fogCodec';
import { packMap } from '../../../src/application/board/mapCodec';
import { emptyFog } from '../../../src/domain/board/fog/FogMemory';
import { NO_BARS } from '../../../src/domain/board/tokenBars';
import { NO_CONDITIONS, NO_DEATH_SAVES } from '../../../src/domain/board/tokenConditions';
import { openMap } from '../../domain/board/moveFixtures';
import { takesMore, tolerated } from '../../domain/shared/tolerated';
import { boardToken } from '../../server/board/boardFixtures';

/** What a function that does not know a field of a token yet leaves out, and what it reads as. */
const LATER = {
  monsterId: null,
  hpCurrent: null,
  hpMax: null,
  hpState: null,
  bars: NO_BARS,
  borderColor: null,
  noticeDc: null,
  portraitAssetId: null,
  defaultPortrait: null,
  conditions: NO_CONDITIONS,
  exhaustion: 0,
  deathSaves: NO_DEATH_SAVES,
};
const full = {
  ...boardToken(),
  ownerId: 'u1',
  characterId: 'c1',
  ambientScript: 'guardia-de-ronda',
  light: { brightFeet: 20 },
  monsterId: 'orc',
  noticeDc: 12,
  hpCurrent: 3,
  hpMax: 15,
  hpState: 'hurt',
  bars: [{ name: 'Magia', current: 1, max: 2, extra: 0, shown: true }, null, null],
  borderColor: '#aabbcc',
  conditions: ['prone'],
  exhaustion: 2,
  deathSaves: { successes: 1, failures: 2, stable: false },
  portraitAssetId: 'a1',
  defaultPortrait: 'orco',
  copyOf: 't0',
  cover: { label: 'Mendigo', side: 'neutral', portrait: 'gente-tabernera' },
};
const tokenRead = (raw: unknown) =>
  tokensAnswerFromJson({ version: 1, tokens: [raw] })?.tokens[0] ?? null;

describe('a token', () => {
  test('is read whole, and strictly but for what an older function leaves out', () => {
    expect(tokenRead(full)).toStrictEqual(full);
    const lax = tolerated(tokenRead, full).filter((path) => !/^(light|bars)\./.test(path));
    const later = Object.keys(LATER).map((field) => `${field}?`);
    expect(new Set(lax)).toStrictEqual(new Set([...later, 'cover.portrait?']));
    expect(takesMore(tokenRead, full).filter((path) => !/^bars/.test(path))).toStrictEqual([
      'light',
    ]);
    const older = Object.fromEntries(Object.entries(full).filter(([field]) => !(field in LATER)));
    expect(tokenRead(older)).toStrictEqual({ ...full, ...LATER });
    const { portrait: _portrait, ...cover } = full.cover;
    expect(tokenRead({ ...full, cover })?.cover).toStrictEqual({ ...cover, portrait: null });
  });

  test('may have nothing of what it can lack', () => {
    const bare = {
      ...full,
      ...LATER,
      ownerId: null,
      characterId: null,
      ambientScript: null,
      light: null,
      copyOf: null,
      cover: null,
    };
    expect(tokenRead(bare)).toStrictEqual(bare);
    expect(tokenRead({ ...full, cover: { ...full.cover, portrait: null } })).not.toBeNull();
    for (const hpState of ['unhurt', 'hurt', 'bloodied', 'down']) {
      expect(tokenRead({ ...full, hpState })?.hpState).toBe(hpState);
    }
    for (const over of [{ side: 'enemy' }, { category: 'colossal' }, { borderColor: 'red' }]) {
      expect(tokenRead({ ...full, ...over })).toBeNull();
    }
  });
});

describe('the answers that change a board', () => {
  const tokens = [boardToken()];
  const strict: [string, (raw: unknown) => unknown, object][] = [
    ['a move', moveAnswerFromJson, { version: 8, cost: 10, tokens }],
    ['a place', placeAnswerFromJson, { version: 8, tokenId: 't', tokens }],
    ['several tokens', tokensMadeFromJson, { version: 8, tokenIds: ['t'], tokens }],
    ['a change', tokensAnswerFromJson, { version: 8, tokens }],
    [
      'a door',
      doorAnswerFromJson,
      { version: 8, edge: { axis: 'vertical', index: 4 }, state: 'open' },
    ],
    ['a created board', createdBoardFromJson, { boardId: 'b', version: 1 }],
    ['an active board', activatedBoardFromJson, { boardId: 'b' }],
    ['a gathered party', gatheredPartyFromJson, { placed: 3, version: 8 }],
  ];

  test.each(strict)(
    '%s is read whole and is refused with anything wrong, less or more',
    (_name, read, good) => {
      expect(read(good)).toStrictEqual(good);
      const ofTokens = (path: string) => path.startsWith('tokens.0.');
      expect(tolerated(read, good).filter((path) => !ofTokens(path))).toStrictEqual([]);
      expect(takesMore(read, good).filter((path) => !ofTokens(path))).toStrictEqual([]);
    },
  );

  test('a door has an axis and a state of the list', () => {
    const door = { version: 8, edge: { axis: 'horizontal', index: 4 }, state: 'closed' };
    expect(doorAnswerFromJson(door)).toStrictEqual(door);
    expect(doorAnswerFromJson({ ...door, state: 'locked' })).not.toBeNull();
    expect(doorAnswerFromJson({ ...door, state: 'ajar' })).toBeNull();
    expect(doorAnswerFromJson({ ...door, edge: { axis: 'slash', index: 4 } })).toBeNull();
  });

  test('a search may be a replay, and a transfer may say how many are elsewhere', () => {
    const search = { version: 8, total: 14, natural: 11, found: true, replayed: true };
    expect(searchAnswerFromJson(search)).toStrictEqual(search);
    expect(tolerated(searchAnswerFromJson, search)).toStrictEqual(['replayed?']);
    expect(takesMore(searchAnswerFromJson, search)).toStrictEqual([]);
    const { replayed: _replayed, ...once } = search;
    expect(searchAnswerFromJson(once)).toStrictEqual(once);
    const transfer = { fromBoardId: 'b', moved: 4, version: 8, elsewhere: 2 };
    expect(transferredGroupFromJson(transfer)).toStrictEqual(transfer);
    expect(tolerated(transferredGroupFromJson, transfer)).toStrictEqual(['elsewhere?']);
    expect(takesMore(transferredGroupFromJson, transfer)).toStrictEqual([]);
    const { elsewhere: _elsewhere, ...older } = transfer;
    expect(transferredGroupFromJson(older)?.elsewhere).toBe(0);
  });

  test('a route, a stroke of fog, some edges and a visit to a map may say more', () => {
    const route = { route: [{ x: 1, y: 2 }] };
    expect(routeAnswerFromJson({ ...route, version: 3 })).toStrictEqual(route);
    expect(tolerated(routeAnswerFromJson, route)).toStrictEqual([]);
    expect(takesMore(routeAnswerFromJson, route)).toStrictEqual(['']);
    expect(fogAnswerFromJson({ version: 1, changed: 3 })).toStrictEqual({ version: 1 });
    expect(tolerated(fogAnswerFromJson, { version: 1 })).toStrictEqual([]);
    expect(fogAnswerFromJson({ version: 0 })).toBeNull();
    const edges = { version: 1, changed: 0 };
    expect(edgesAnswerFromJson({ ...edges, more: 1 })).toStrictEqual(edges);
    expect(tolerated(edgesAnswerFromJson, edges)).toStrictEqual([]);
    expect(edgesAnswerFromJson({ ...edges, version: 0 })).toBeNull();
    expect(edgesAnswerFromJson({ ...edges, changed: -1 })).toBeNull();
    const went = { boardId: 'b', created: true };
    expect(wentToMapFromJson({ ...went, more: 1 })).toStrictEqual(went);
    expect(wentToMapFromJson({ boardId: 'b', created: 'yes' })?.created).toBe(false);
    expect(tolerated(wentToMapFromJson, went)).toStrictEqual(['created', 'created?']);
    expect([secretActAnswerFromJson({ x: 1 }), secretActAnswerFromJson(null)]).toStrictEqual([
      {},
      null,
    ]);
  });
});

describe('the view of a board', () => {
  const view = {
    version: 4,
    viewer: 'party',
    map: JSON.parse(JSON.stringify(packMap(openMap(3, 2)))),
    backgroundAssetId: 'a1',
    fog: encodeFog(emptyFog(3, 2)),
    tokens: [boardToken()],
    viewers: ['t1'],
  };

  test('holds a map with its background, the fog of a map of that size and the tokens', () => {
    const read = {
      version: 4,
      viewer: 'party',
      map: { ...openMap(3, 2), background: { assetId: 'a1' } },
      fog: emptyFog(3, 2),
      tokens: [boardToken()],
      viewers: ['t1'],
    };
    expect(viewAnswerFromJson(view)).toStrictEqual(read);
    expect(viewAnswerFromJson({ ...view, backgroundAssetId: null })?.map.background).toBeNull();
    const outside = (path: string) => !/^(map|tokens\.0)\./.test(path);
    expect(tolerated(viewAnswerFromJson, view).filter(outside)).toStrictEqual([]);
    expect(viewAnswerFromJson({ ...view, more: 1 })).toBeNull();
    for (const over of [{ map: {} }, { fog: 'AAA' }, { fog: encodeFog(emptyFog(9, 9)) }]) {
      expect(viewAnswerFromJson({ ...view, ...over })).toBeNull();
    }
  });
});

describe('the boards of a campaign', () => {
  const row = {
    id: 'a',
    name: 'Uno',
    version: 2,
    created_at: 'ayer',
    source_map_id: 'm1',
    background_asset_id: 'f1',
    campaigns: { active_board_id: 'a' },
  };
  const read = {
    id: 'a',
    name: 'Uno',
    version: 2,
    createdAt: 'ayer',
    sourceMapId: 'm1',
    backgroundAssetId: 'f1',
    active: true,
  };

  test('are read in order, with the one the campaign plays on, or none', () => {
    expect(boardSummariesFromRows([row, { ...row, id: 'b' }])).toStrictEqual([
      read,
      { ...read, id: 'b', active: false },
    ]);
    const bare = { ...row, source_map_id: null, background_asset_id: null };
    for (const campaigns of [null, { active_board_id: null }]) {
      expect(boardSummariesFromRows([{ ...bare, campaigns }])).toStrictEqual([
        { ...read, sourceMapId: null, backgroundAssetId: null, active: false },
      ]);
    }
    expect(boardSummariesFromRows(null)).toBeNull();
    expect(tolerated(boardSummariesFromRows, [row])).toStrictEqual([]);
    expect(takesMore(boardSummariesFromRows, [row])).toStrictEqual([]);
  });
});

describe('the secrets of a board', () => {
  const mark = { tokenId: 't', score: 9, dc: 12, found: true };
  const zone = { id: 'z', kind: 'trap', cells: [1, 9] };
  const found = {
    version: 4,
    viewer: 'party',
    view: 'found',
    zones: [{ ...zone, clue: { text: 'Un siseo', sense: 'sound' } }],
    stirs: [{ id: 'stir-0', cells: [3] }],
  };
  const whole = {
    version: 4,
    viewer: 'gm',
    view: 'gm',
    zones: [
      {
        ...zone,
        name: 'Foso',
        dc: 12,
        skillId: 'perception',
        marks: [mark],
        clue: { text: 'Un siseo', sense: 'sound', feet: 20 },
        trap: { armed: false, timesSprung: 2, pending: true },
        stepped: ['t1'],
      },
    ],
    hiding: [{ tokenId: 'lobo', name: 'Lobo', dc: 12, cells: [3], marks: [mark] }],
  };

  test('are what the group found, or everything for the game master, and nothing of one in the other', () => {
    for (const answer of [found, whole]) {
      expect(secretsAnswerFromJson(answer)).toStrictEqual(answer);
      expect(takesMore(secretsAnswerFromJson, answer)).toStrictEqual([]);
    }
    expect(tolerated(secretsAnswerFromJson, found)).toStrictEqual(['zones.0.clue?', 'stirs?']);
    expect(tolerated(secretsAnswerFromJson, whole)).toStrictEqual([
      'zones.0.clue?',
      'zones.0.trap?',
      'zones.0.stepped?',
      'hiding?',
    ]);
    const { hiding: _hiding, ...older } = whole;
    expect(secretsAnswerFromJson(older)).toStrictEqual(older);
    expect(secretsAnswerFromJson({ ...found, view: 'gm' })).toBeNull();
  });

  test('are zones of every kind, some that nobody can notice', () => {
    const only = (over: object) =>
      secretsAnswerFromJson({ ...whole, zones: [{ ...whole.zones[0], ...over }] });
    for (const kind of ['trap', 'secret', 'trigger', 'area']) expect(only({ kind })).not.toBeNull();
    expect(only({ dc: null, skillId: null })).not.toBeNull();
    expect(only({ kind: 'door' })).toBeNull();
    expect(only({ clue: { text: 'x', sense: 'touch', feet: 5 } })).toBeNull();
  });
});

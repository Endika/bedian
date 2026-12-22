import { describe, expect, test } from 'vitest';
import {
  activatedBoardFromJson,
  boardSummariesFromRows,
  copyAnswerFromJson,
  createdBoardFromJson,
  doorAnswerFromJson,
  edgesAnswerFromJson,
  fogAnswerFromJson,
  gatheredPartyFromJson,
  moveAnswerFromJson,
  placeAnswerFromJson,
  placeManyAnswerFromJson,
  routeAnswerFromJson,
  searchAnswerFromJson,
  secretActAnswerFromJson,
  secretsAnswerFromJson,
  tokensAnswerFromJson,
  transferredGroupFromJson,
  viewAnswerFromJson,
  wentToMapFromJson,
} from '../../../src/application/board/boardAnswers';
import { encodeFog } from '../../../src/application/board/fogCodec';
import { packMap } from '../../../src/application/board/mapCodec';
import { emptyFog } from '../../../src/domain/board/fog/FogMemory';
import { openMap } from '../../domain/board/moveFixtures';
import { boardToken } from '../../server/board/boardFixtures';

const move = (overrides: Record<string, unknown> = {}) => ({
  version: 8,
  cost: 10,
  tokens: [boardToken()],
  ...overrides,
});

describe('moveAnswerFromJson', () => {
  test('reads the version, the cost and every token', () => {
    const lit = boardToken({
      light: { brightFeet: 20 },
      ownerId: null,
      characterId: 'c1',
      side: 'foe',
    });
    expect(moveAnswerFromJson(move({ tokens: [boardToken(), lit] }))).toStrictEqual({
      version: 8,
      cost: 10,
      tokens: [boardToken(), lit],
    });
    expect(moveAnswerFromJson(move({ tokens: [] }))?.tokens).toStrictEqual([]);
  });

  test('refuses a token that is no object', () => {
    expect(moveAnswerFromJson(move({ tokens: [null] }))).toBeNull();
    expect(moveAnswerFromJson(move({ tokens: ['t1'] }))).toBeNull();
  });

  test('reads the script of a background character', () => {
    const guard = boardToken({ side: 'ambient', ownerId: null, ambientScript: 'guardia-de-ronda' });
    expect(moveAnswerFromJson(move({ tokens: [guard] }))?.tokens).toStrictEqual([guard]);
    for (const ambientScript of [undefined, 7]) {
      expect(moveAnswerFromJson(move({ tokens: [{ ...guard, ambientScript }] }))).toBeNull();
    }
  });

  test.each([
    ['null', null],
    ['no version', move({ version: undefined })],
    ['a cost with decimals', move({ cost: 2.5 })],
    ['tokens that are no list', move({ tokens: {} })],
    ['an extra field', move({ extra: 1 })],
    ['a token with an unknown side', move({ tokens: [{ ...boardToken(), side: 'enemy' }] })],
    [
      'a token with an unknown category',
      move({ tokens: [{ ...boardToken(), category: 'giant' }] }),
    ],
    ['a token with a light that is a list', move({ tokens: [{ ...boardToken(), light: [] }] })],
    ['a token with a light that is text', move({ tokens: [{ ...boardToken(), light: 'on' }] })],
    [
      'a token with a light that is undefined',
      move({ tokens: [{ ...boardToken(), light: undefined }] }),
    ],
    ['a token without hidden', move({ tokens: [{ ...boardToken(), hidden: undefined }] })],
    ['a token with an extra field', move({ tokens: [{ ...boardToken(), secret: 1 }] })],
  ])('refuses %s', (_, raw) => {
    expect(moveAnswerFromJson(raw)).toBeNull();
  });
});

describe('placeAnswerFromJson', () => {
  const placed = (overrides: Record<string, unknown> = {}) => ({
    version: 8,
    tokenId: 't9',
    tokens: [boardToken()],
    ...overrides,
  });

  test('reads the version, the id of the token and every token', () => {
    expect(placeAnswerFromJson(placed())).toStrictEqual({
      version: 8,
      tokenId: 't9',
      tokens: [boardToken()],
    });
  });

  test.each([
    ['null', null],
    ['no id', placed({ tokenId: undefined })],
    ['an id that is a number', placed({ tokenId: 9 })],
    ['no version', placed({ version: undefined })],
    ['tokens that are no list', placed({ tokens: {} })],
    ['a token with an unknown side', placed({ tokens: [{ ...boardToken(), side: 'enemy' }] })],
    ['an extra field', placed({ cost: 1 })],
  ])('refuses %s', (_, raw) => {
    expect(placeAnswerFromJson(raw)).toBeNull();
  });
});

describe('tokensAnswerFromJson', () => {
  test('reads the version and every token', () => {
    expect(tokensAnswerFromJson({ version: 8, tokens: [boardToken()] })).toStrictEqual({
      version: 8,
      tokens: [boardToken()],
    });
    expect(tokensAnswerFromJson({ version: 8, tokens: [] })?.tokens).toStrictEqual([]);
  });

  test.each([
    ['null', null],
    ['no version', { tokens: [] }],
    ['no tokens', { version: 8 }],
    ['a token that is not one', { version: 8, tokens: [{ id: 'x' }] }],
    ['an extra field', { version: 8, tokens: [], tokenId: 't' }],
  ])('refuses %s', (_, raw) => {
    expect(tokensAnswerFromJson(raw)).toBeNull();
  });
});

describe('doorAnswerFromJson', () => {
  const door = { version: 4, edge: { axis: 'horizontal', index: 12 }, state: 'closed' };

  test('reads a door', () => {
    expect(doorAnswerFromJson(door)).toStrictEqual(door);
    expect(doorAnswerFromJson({ ...door, state: 'open' })?.state).toBe('open');
    expect(doorAnswerFromJson({ ...door, state: 'locked' })?.state).toBe('locked');
  });

  test.each([
    ['a state that is not one', { ...door, state: 'ajar' }],
    ['an axis that is not one', { ...door, edge: { axis: 'up', index: 1 } }],
    ['no edge', { version: 4, state: 'open' }],
    ['null', null],
  ])('refuses %s', (_, raw) => {
    expect(doorAnswerFromJson(raw)).toBeNull();
  });
});

describe('fogAnswerFromJson', () => {
  test('reads the version and ignores what a newer function may add', () => {
    expect(fogAnswerFromJson({ version: 4 })).toStrictEqual({ version: 4 });
    expect(fogAnswerFromJson({ version: 1, changed: 3 })).toStrictEqual({ version: 1 });
  });

  test.each([
    ['nothing', undefined],
    ['null', null],
    ['text', 'x'],
    ['no version', {}],
    ['a version with decimals', { version: 1.5 }],
    ['a version of zero', { version: 0 }],
    ['a version as text', { version: '4' }],
  ])('refuses %s', (_, raw) => {
    expect(fogAnswerFromJson(raw)).toBeNull();
  });
});

describe('edgesAnswerFromJson', () => {
  test('reads the version and the count, and ignores what a newer function may add', () => {
    expect(edgesAnswerFromJson({ version: 4, changed: 0 })).toStrictEqual({
      version: 4,
      changed: 0,
    });
    expect(edgesAnswerFromJson({ version: 1, changed: 3, extra: true })).toStrictEqual({
      version: 1,
      changed: 3,
    });
  });

  test.each([
    ['nothing', undefined],
    ['null', null],
    ['text', 'x'],
    ['no version', { changed: 1 }],
    ['no count', { version: 1 }],
    ['a version with decimals', { version: 1.5, changed: 1 }],
    ['a version of zero', { version: 0, changed: 1 }],
    ['a count with decimals', { version: 1, changed: 0.5 }],
    ['a negative count', { version: 1, changed: -1 }],
    ['a count as text', { version: 1, changed: '1' }],
  ])('refuses %s', (_, raw) => {
    expect(edgesAnswerFromJson(raw)).toBeNull();
  });
});

describe('viewAnswerFromJson', () => {
  const view = (overrides: Record<string, unknown> = {}) => ({
    version: 4,
    viewer: 'party',
    map: JSON.parse(JSON.stringify(packMap(openMap(3, 2)))),
    backgroundAssetId: null,
    fog: encodeFog(emptyFog(3, 2)),
    tokens: [boardToken()],
    viewers: ['t1'],
    ...overrides,
  });

  test('reads the version, the viewer, the map without a background, the fog, the tokens and the viewers', () => {
    expect(viewAnswerFromJson(view())).toStrictEqual({
      version: 4,
      viewer: 'party',
      map: { ...openMap(3, 2), background: null },
      fog: emptyFog(3, 2),
      tokens: [boardToken()],
      viewers: ['t1'],
    });
  });

  test('reads whether the grid is shown: hidden when the map says so, shown when it says nothing', () => {
    const hidden = JSON.parse(JSON.stringify(packMap({ ...openMap(3, 2), gridShown: false })));
    expect(viewAnswerFromJson(view({ map: hidden }))?.map.gridShown).toBe(false);
    expect(viewAnswerFromJson(view())?.map.gridShown).toBe(true);
  });

  test('reads whether the walls are shown: hidden when the map says so, shown when it says nothing', () => {
    const hidden = JSON.parse(JSON.stringify(packMap({ ...openMap(3, 2), wallsShown: false })));
    expect(viewAnswerFromJson(view({ map: hidden }))?.map.wallsShown).toBe(false);
    expect(viewAnswerFromJson(view())?.map.wallsShown).toBe(true);
  });

  test('reads the diagonal walls: as the map has them, none when it says nothing', () => {
    const map = openMap(3, 2);
    const diagonals = map.diagonals.map((_, index) => (index === 1 ? 'slash' : 'none'));
    const crossed = JSON.parse(JSON.stringify(packMap({ ...map, diagonals })));
    expect(viewAnswerFromJson(view({ map: crossed }))?.map.diagonals).toStrictEqual(diagonals);
    expect(viewAnswerFromJson(view())?.map.diagonals).toStrictEqual(map.diagonals);
  });

  test('reads the props: as the map has them, none, with no key, when it says nothing', () => {
    const map = openMap(3, 2);
    const props = [{ id: 'p1', propId: 'chair', x: 1, y: 0, rotation: 90 as const }];
    const furnished = JSON.parse(JSON.stringify(packMap({ ...map, props })));
    expect(viewAnswerFromJson(view({ map: furnished }))?.map.props).toStrictEqual(props);
    expect(viewAnswerFromJson(view())?.map).not.toHaveProperty('props');
  });

  test('puts the background asset on the map', () => {
    expect(viewAnswerFromJson(view({ backgroundAssetId: 'a1' }))?.map.background).toStrictEqual({
      assetId: 'a1',
    });
  });

  test.each([
    ['null', null],
    ['no version', view({ version: undefined })],
    ['a viewer that is not text', view({ viewer: 1 })],
    ['a map that is not an object', view({ map: 'x' })],
    ['a map that is not a map', view({ map: {} })],
    ['a fog that is not canonical', view({ fog: 'AAA' })],
    ['a fog of another size', view({ fog: encodeFog(emptyFog(9, 9)) })],
    ['a background that is a number', view({ backgroundAssetId: 3 })],
    ['a token that is not one', view({ tokens: [{ id: 'x' }] })],
    ['no viewers', view({ viewers: undefined })],
    ['a viewer that is not text', view({ viewers: [1] })],
  ])('is null for %s', (_, raw) => {
    expect(viewAnswerFromJson(raw)).toBeNull();
  });
});

describe('createdBoardFromJson', () => {
  test('reads the id and the version, and nothing else', () => {
    expect(createdBoardFromJson({ boardId: 'b1', version: 1 })).toStrictEqual({
      boardId: 'b1',
      version: 1,
    });
  });

  test.each([
    ['null', null],
    ['no id', { version: 1 }],
    ['an id that is a number', { boardId: 1, version: 1 }],
    ['a version with decimals', { boardId: 'b1', version: 1.5 }],
    ['an extra field', { boardId: 'b1', version: 1, more: 1 }],
  ])('refuses %s', (_, raw) => {
    expect(createdBoardFromJson(raw)).toBeNull();
  });
});

describe('boardSummariesFromRows', () => {
  test('reads the rows in order and names the date as the screen does', () => {
    expect(
      boardSummariesFromRows([
        {
          id: 'a',
          name: 'Uno',
          version: 2,
          created_at: 'ayer',
          source_map_id: 'm1',
          background_asset_id: 'x1',
          campaigns: { active_board_id: 'b' },
        },
        {
          id: 'b',
          name: 'Dos',
          version: 1,
          created_at: 'hoy',
          source_map_id: null,
          background_asset_id: null,
          campaigns: { active_board_id: 'b' },
        },
      ]),
    ).toStrictEqual([
      {
        id: 'a',
        name: 'Uno',
        version: 2,
        createdAt: 'ayer',
        sourceMapId: 'm1',
        backgroundAssetId: 'x1',
        active: false,
      },
      {
        id: 'b',
        name: 'Dos',
        version: 1,
        createdAt: 'hoy',
        sourceMapId: null,
        backgroundAssetId: null,
        active: true,
      },
    ]);
    expect(boardSummariesFromRows([])).toStrictEqual([]);
  });

  test.each([null, { active_board_id: null }])(
    'a campaign with %j plays on no board',
    (campaigns) => {
      expect(
        boardSummariesFromRows([
          {
            id: 'a',
            name: 'Uno',
            version: 2,
            created_at: 'ayer',
            source_map_id: null,
            background_asset_id: null,
            campaigns,
          },
        ]),
      ).toStrictEqual([
        {
          id: 'a',
          name: 'Uno',
          version: 2,
          createdAt: 'ayer',
          sourceMapId: null,
          backgroundAssetId: null,
          active: false,
        },
      ]);
    },
  );

  const row = {
    id: 'a',
    name: 'n',
    version: 1,
    created_at: 'x',
    source_map_id: null,
    background_asset_id: null,
    campaigns: null,
  };

  test.each([
    ['null', null],
    ['an object', {}],
    ['a row with no name', [{ ...row, name: undefined }]],
    ['a row with no source map', [{ ...row, source_map_id: undefined }]],
    ['a row with no background', [{ ...row, background_asset_id: undefined }]],
    ['a row with no campaign', [{ ...row, campaigns: undefined }]],
    ['a campaign with no active board', [{ ...row, campaigns: {} }]],
    ['one bad row among good ones', [row, 3]],
  ])('refuses %s', (_, raw) => {
    expect(boardSummariesFromRows(raw)).toBeNull();
  });
});

describe('placeManyAnswerFromJson', () => {
  test('reads the version, the ids and every token', () => {
    expect(
      placeManyAnswerFromJson({ version: 3, tokenIds: ['x', 'y'], tokens: [boardToken()] }),
    ).toStrictEqual({ version: 3, tokenIds: ['x', 'y'], tokens: [boardToken()] });
  });

  test.each([
    ['null', null],
    ['no ids', { version: 3, tokens: [] }],
    ['ids that are no text', { version: 3, tokenIds: [1], tokens: [] }],
    ['a token that is not one', { version: 3, tokenIds: [], tokens: [{}] }],
  ])('refuses %s', (_, raw) => {
    expect(placeManyAnswerFromJson(raw)).toBeNull();
  });
});

describe('a token with a cover', () => {
  test('is read with the cover, and without one as null', () => {
    const covered = boardToken({
      cover: { label: 'La posadera', side: 'neutral', portrait: null },
    });
    expect(
      tokensAnswerFromJson({ version: 3, tokens: [covered, boardToken()] })?.tokens,
    ).toStrictEqual([covered, boardToken()]);
  });

  test.each([
    ['the portrait it shows', { portrait: 'gente-tabernera' }, 'gente-tabernera'],
    ['none from a function that knows no portraits yet', {}, null],
  ])('tells %s', (_, more, portrait) => {
    const cover = { label: 'La posadera', side: 'neutral', ...more };
    const read = tokensAnswerFromJson({ version: 3, tokens: [{ ...boardToken(), cover }] });
    expect(read?.tokens[0]?.cover).toStrictEqual({
      label: 'La posadera',
      side: 'neutral',
      portrait,
    });
  });

  test.each([
    ['a side that is not a foe or a neutral', { label: 'a', side: 'party' }],
    ['no name', { side: 'foe' }],
    ['a name that is no text', { label: 3, side: 'foe' }],
    ['a portrait that is no text', { label: 'a', side: 'foe', portrait: 3 }],
    ['no shape at all', 'La posadera'],
  ])('refuses a cover with %s', (_, cover) => {
    expect(tokensAnswerFromJson({ version: 3, tokens: [{ ...boardToken(), cover }] })).toBeNull();
  });
});

describe('a token with a creature', () => {
  test('is read with the creature, and without one as null', () => {
    const spider = boardToken({ monsterId: 'giant-spider' });
    expect(
      tokensAnswerFromJson({ version: 3, tokens: [spider, boardToken()] })?.tokens,
    ).toStrictEqual([spider, boardToken()]);
  });

  test('is read from a function that does not know the creature yet, as none', () => {
    const { monsterId: _, ...old } = boardToken();
    expect(tokensAnswerFromJson({ version: 3, tokens: [old] })?.tokens).toStrictEqual([
      boardToken({ monsterId: null }),
    ]);
  });

  test('is refused with a creature that is no text, or with one key more', () => {
    expect(
      tokensAnswerFromJson({ version: 3, tokens: [{ ...boardToken(), monsterId: 3 }] }),
    ).toBeNull();
    expect(
      tokensAnswerFromJson({ version: 3, tokens: [{ ...boardToken(), extra: null }] }),
    ).toBeNull();
    expect(tokensAnswerFromJson({ version: 3, tokens: [null] })).toBeNull();
  });
});

describe('copyAnswerFromJson', () => {
  test('reads the version, the ids and every token, with the copy it is of', () => {
    const copy = boardToken({ id: 'c', copyOf: 'o' });
    expect(copyAnswerFromJson({ version: 3, tokenIds: ['c'], tokens: [copy] })).toStrictEqual({
      version: 3,
      tokenIds: ['c'],
      tokens: [copy],
    });
  });

  test.each([
    ['null', null],
    ['no ids', { version: 3, tokens: [] }],
    [
      'a token without its copy field',
      { version: 3, tokenIds: [], tokens: [{ ...boardToken(), copyOf: undefined }] },
    ],
    [
      'a copy that is no text',
      { version: 3, tokenIds: [], tokens: [{ ...boardToken(), copyOf: 4 }] },
    ],
  ])('refuses %s', (_, raw) => {
    expect(copyAnswerFromJson(raw)).toBeNull();
  });
});

describe('activatedBoardFromJson', () => {
  test('reads the board', () => {
    expect(activatedBoardFromJson({ boardId: 'b1' })).toStrictEqual({ boardId: 'b1' });
  });

  test.each([null, {}, { boardId: 3 }])('refuses %j', (raw) => {
    expect(activatedBoardFromJson(raw)).toBeNull();
  });
});

describe('gatheredPartyFromJson', () => {
  test('reads how many were placed and the new version', () => {
    expect(gatheredPartyFromJson({ placed: 3, version: 9 })).toStrictEqual({
      placed: 3,
      version: 9,
    });
  });

  test.each([
    ['nothing', null],
    ['no count', { version: 9 }],
    ['a count that is no number', { placed: 'x', version: 9 }],
    ['more than it says', { placed: 3, version: 9, extra: 1 }],
  ])('refuses %s', (_name, raw) => {
    expect(gatheredPartyFromJson(raw)).toBeNull();
  });
});

describe('transferredGroupFromJson', () => {
  test('reads the board the party left, how many tokens went and the new version', () => {
    expect(
      transferredGroupFromJson({ fromBoardId: 'a', moved: 2, elsewhere: 1, version: 9 }),
    ).toStrictEqual({ fromBoardId: 'a', moved: 2, elsewhere: 1, version: 9 });
  });

  test('reads a missing count of other boards as none, for a function that does not say', () => {
    expect(transferredGroupFromJson({ fromBoardId: 'a', moved: 2, version: 9 })).toStrictEqual({
      fromBoardId: 'a',
      moved: 2,
      elsewhere: 0,
      version: 9,
    });
  });

  test.each([
    ['nothing', null],
    ['no board', { moved: 2, version: 9 }],
    ['a count that is no number', { fromBoardId: 'a', moved: 'x', version: 9 }],
    [
      'a count of other boards that is no number',
      { fromBoardId: 'a', moved: 2, elsewhere: 'x', version: 9 },
    ],
    ['more than it says', { fromBoardId: 'a', moved: 2, version: 9, extra: 1 }],
  ])('refuses %s', (_name, raw) => {
    expect(transferredGroupFromJson(raw)).toBeNull();
  });
});

describe('wentToMapFromJson', () => {
  test('reads the board and whether it was made', () => {
    expect(wentToMapFromJson({ boardId: 'b1', created: true })).toStrictEqual({
      boardId: 'b1',
      created: true,
    });
    expect(wentToMapFromJson({ boardId: 'b1', created: false })).toStrictEqual({
      boardId: 'b1',
      created: false,
    });
  });

  test('is tolerant: a missing or odd created reads as no, and more fields are ignored', () => {
    expect(wentToMapFromJson({ boardId: 'b1' })).toStrictEqual({ boardId: 'b1', created: false });
    expect(wentToMapFromJson({ boardId: 'b1', created: 'yes' })).toStrictEqual({
      boardId: 'b1',
      created: false,
    });
    expect(wentToMapFromJson({ boardId: 'b1', created: true, more: 1 })).toStrictEqual({
      boardId: 'b1',
      created: true,
    });
  });

  test.each([null, [], 'b1', {}, { boardId: 3 }, { created: true }])('refuses %j', (raw) => {
    expect(wentToMapFromJson(raw)).toBeNull();
  });
});

describe('a token with hit points', () => {
  test('is read with the numbers of the party, or with the state of anyone else', () => {
    const ally = boardToken({ hpCurrent: -2, hpMax: 9 });
    const orc = boardToken({ id: 'orc', hpState: 'hurt' });
    expect(tokensAnswerFromJson({ version: 3, tokens: [ally, orc] })?.tokens).toStrictEqual([
      ally,
      orc,
    ]);
  });

  test('is read from a function that does not know hit points yet, as none', () => {
    const { hpCurrent: _c, hpMax: _m, hpState: _s, ...old } = boardToken();
    expect(tokensAnswerFromJson({ version: 3, tokens: [old] })?.tokens).toStrictEqual([
      boardToken(),
    ]);
  });

  test.each([
    ['of a text', { hpCurrent: '3' }],
    ['of a fraction', { hpMax: 2.5 }],
    ['of a state that is unknown', { hpState: 'dead' }],
    ['of a state as a number', { hpState: 1 }],
  ])('is refused with hit points %s', (_, over) => {
    expect(tokensAnswerFromJson({ version: 3, tokens: [{ ...boardToken(), ...over }] })).toBeNull();
  });

  test.each(['unhurt', 'hurt', 'bloodied', 'down'] as const)('reads the state %s', (hpState) => {
    expect(
      tokensAnswerFromJson({ version: 3, tokens: [{ ...boardToken(), hpState }] })?.tokens[0]
        ?.hpState,
    ).toBe(hpState);
  });
});

describe('a token with bars', () => {
  const bars = [{ name: 'Magia', current: 2, max: 3, extra: 1, shown: true }, null, null];

  test('is read with its bars', () => {
    const caster = boardToken({ bars });
    expect(tokensAnswerFromJson({ version: 3, tokens: [caster] })?.tokens).toStrictEqual([caster]);
  });

  test('is read from a function that does not know bars yet, as none', () => {
    const { bars: _bars, ...old } = boardToken();
    expect(tokensAnswerFromJson({ version: 3, tokens: [old] })?.tokens).toStrictEqual([
      boardToken(),
    ]);
  });

  test.each([
    ['that are not a list', {}],
    ['that are null', null],
    ['of two places', [null, null]],
    ['with a bar that is not one', [{ name: 'Magia' }, null, null]],
    [
      'with a bar of a maximum of 0',
      [{ name: 'Magia', current: 0, max: 0, extra: 0, shown: true }, null, null],
    ],
  ])('is refused with bars %s', (_, over) => {
    expect(
      tokensAnswerFromJson({ version: 3, tokens: [{ ...boardToken(), bars: over }] }),
    ).toBeNull();
  });
});

describe('a token with a border colour and a portrait', () => {
  test('is read with both', () => {
    const framed = boardToken({ borderColor: '#12ab9f', portraitAssetId: 'asset-1' });
    expect(tokensAnswerFromJson({ version: 3, tokens: [framed] })?.tokens).toStrictEqual([framed]);
  });

  test('is read from a function that does not know them yet, as none', () => {
    const { borderColor: _border, portraitAssetId: _portrait, ...old } = boardToken();
    expect(tokensAnswerFromJson({ version: 3, tokens: [old] })?.tokens).toStrictEqual([
      boardToken(),
    ]);
  });

  test.each([
    ['in capitals', '#ABCDEF'],
    ['a name', 'red'],
    ['short', '#abc'],
    ['a number', 0x12ab9f],
  ])('is refused with a border colour %s', (_, borderColor) => {
    expect(
      tokensAnswerFromJson({ version: 3, tokens: [{ ...boardToken(), borderColor }] }),
    ).toBeNull();
  });

  test('is refused with a portrait that is no text', () => {
    expect(
      tokensAnswerFromJson({ version: 3, tokens: [{ ...boardToken(), portraitAssetId: 7 }] }),
    ).toBeNull();
  });
});

describe('a token with a difficulty to be noticed', () => {
  test('is read with it, and from a function that does not know it yet as none', () => {
    const hiding = boardToken({ hidden: true, noticeDc: 14 });
    expect(tokensAnswerFromJson({ version: 3, tokens: [hiding] })?.tokens).toStrictEqual([hiding]);
    const { noticeDc: _dc, ...old } = hiding;
    expect(tokensAnswerFromJson({ version: 3, tokens: [old] })?.tokens).toStrictEqual([
      boardToken({ hidden: true }),
    ]);
  });

  test.each([
    ['text', '14'],
    ['a fraction', 1.5],
  ])('is refused with a difficulty that is %s', (_, noticeDc) => {
    expect(
      tokensAnswerFromJson({ version: 3, tokens: [{ ...boardToken(), noticeDc }] }),
    ).toBeNull();
  });
});

describe('a token with conditions and death saves', () => {
  const worn = {
    conditions: ['prone', 'poisoned'],
    exhaustion: 2,
    deathSaves: { successes: 1, failures: 2, stable: true },
  };

  test('is read with them', () => {
    const hurt = boardToken(worn);
    expect(tokensAnswerFromJson({ version: 3, tokens: [hurt] })?.tokens).toStrictEqual([hurt]);
  });

  test('is read from a function that does not know them yet, as none', () => {
    const { conditions: _c, exhaustion: _e, deathSaves: _d, ...old } = boardToken();
    expect(tokensAnswerFromJson({ version: 3, tokens: [old] })?.tokens).toStrictEqual([
      boardToken(),
    ]);
  });

  test.each([
    ['conditions that are not a list', 'prone'],
    ['a condition that is no id', ['Prone']],
    ['sixteen conditions', Array.from({ length: 16 }, (_, i) => `c${i}`)],
  ])('is refused with %s', (_, conditions) => {
    expect(
      tokensAnswerFromJson({ version: 3, tokens: [{ ...boardToken(), conditions }] }),
    ).toBeNull();
  });

  test.each([-1, 7, 1.5, '2', null])('is refused with an exhaustion of %j', (exhaustion) => {
    expect(
      tokensAnswerFromJson({ version: 3, tokens: [{ ...boardToken(), exhaustion }] }),
    ).toBeNull();
  });

  test.each([
    ['of four successes', { successes: 4, failures: 0, stable: false }],
    ['with no stable', { successes: 0, failures: 0 }],
    ['that are null', null],
  ])('is refused with death saves %s', (_, deathSaves) => {
    expect(
      tokensAnswerFromJson({ version: 3, tokens: [{ ...boardToken(), deathSaves }] }),
    ).toBeNull();
  });
});

describe('secretsAnswerFromJson', () => {
  const KINDS = ['trap', 'secret', 'trigger', 'area'];
  const found = {
    version: 4,
    viewer: 'party',
    view: 'found',
    zones: KINDS.map((kind, index) => ({ id: `z${index}`, kind, cells: [index, 9] })),
  };
  const whole = {
    version: 4,
    viewer: 'gm',
    view: 'gm',
    zones: KINDS.map((kind, index) => ({
      id: `z${index}`,
      kind,
      name: 'Nota',
      dc: index === 0 ? null : 12,
      skillId: index === 0 ? null : 'perception',
      cells: [index],
      marks: [{ tokenId: 't', score: 9, dc: 12, found: index % 2 === 0 }],
    })),
  };

  test('reads the view that found something and the master’s whole one, by their `view`', () => {
    expect(secretsAnswerFromJson(found)).toStrictEqual(found);
    expect(secretsAnswerFromJson(whole)).toStrictEqual(whole);
    expect(secretsAnswerFromJson({ ...found, zones: [] })).toStrictEqual({ ...found, zones: [] });
  });

  test('reads a view by what it says it is, whoever was asked', () => {
    expect(secretsAnswerFromJson({ ...found, viewer: 'gm' })).toMatchObject({ view: 'found' });
    expect(secretsAnswerFromJson({ ...whole, viewer: 'party' })).toMatchObject({ view: 'gm' });
  });

  test('reads the creatures that hide and what stirs, and an answer without them as it always was', () => {
    const hiding = [
      {
        tokenId: 'lobo',
        name: 'Lobo',
        dc: 12,
        cells: [3, 4],
        marks: [{ tokenId: 't', score: 9, dc: 12, found: false }],
      },
    ];
    const stirs = [{ id: 'stir-0', cells: [3, 4] }];
    expect(secretsAnswerFromJson({ ...whole, hiding })).toStrictEqual({ ...whole, hiding });
    expect(secretsAnswerFromJson({ ...found, stirs })).toStrictEqual({ ...found, stirs });
    expect(secretsAnswerFromJson({ ...whole, hiding: [] })).toStrictEqual({ ...whole, hiding: [] });
    expect(secretsAnswerFromJson(whole)).not.toHaveProperty('hiding');
    expect(secretsAnswerFromJson(found)).not.toHaveProperty('stirs');
  });

  test('refuses them where the view does not tell them, or not as they are', () => {
    const hiding = [{ tokenId: 'lobo', name: 'Lobo', dc: 12, cells: [3], marks: [] }];
    const stirs = [{ id: 'stir-0', cells: [3] }];
    for (const raw of [
      { ...found, hiding },
      { ...whole, stirs },
      { ...whole, hiding: [{ ...hiding[0], dc: null }] },
      { ...whole, hiding: [{ ...hiding[0], extra: 1 }] },
      { ...whole, hiding: [{ ...hiding[0], marks: [{ tokenId: 't', score: 1 }] }] },
      { ...found, stirs: [{ ...stirs[0], name: 'Lobo' }] },
      { ...found, stirs: [{ id: 'stir-0' }] },
      { ...found, stirs: null },
    ]) {
      expect(secretsAnswerFromJson(raw)).toBeNull();
    }
  });

  test('reads a zone with the clue it is told with, and one without it as it always was', () => {
    const clue = { text: 'Un siseo', sense: 'sound' };
    const withClue = { ...found, zones: [{ ...found.zones[0], clue }, found.zones[1]] };
    expect(secretsAnswerFromJson(withClue)).toStrictEqual(withClue);
    const reach = { ...clue, feet: 20 };
    const wholeWithClue = { ...whole, zones: [{ ...whole.zones[0], clue: reach }, whole.zones[1]] };
    expect(secretsAnswerFromJson(wholeWithClue)).toStrictEqual(wholeWithClue);
  });

  test('reads the state of a trap and who stepped on a zone, for the master only', () => {
    const trap = { armed: false, timesSprung: 2, pending: true };
    const withTrap = {
      ...whole,
      zones: [{ ...whole.zones[0], trap, stepped: ['t1', 't2'] }, whole.zones[1]],
    };
    expect(secretsAnswerFromJson(withTrap)).toStrictEqual(withTrap);
    const zone = found.zones[0];
    const whole0 = whole.zones[0];
    for (const raw of [
      { ...found, zones: [{ ...zone, trap }] },
      { ...found, zones: [{ ...zone, stepped: [] }] },
      { ...whole, zones: [{ ...whole0, trap: { armed: true, timesSprung: 1 } }] },
      { ...whole, zones: [{ ...whole0, trap: { ...trap, timesSprung: 1.5 } }] },
      { ...whole, zones: [{ ...whole0, trap: null }] },
      { ...whole, zones: [{ ...whole0, stepped: [1] }] },
    ]) {
      expect(secretsAnswerFromJson(raw)).toBeNull();
    }
  });

  test('refuses a clue that is not what its view tells', () => {
    const zone = found.zones[0];
    const whole0 = whole.zones[0];
    for (const raw of [
      { ...found, zones: [{ ...zone, clue: { text: 'x', sense: 'touch' } }] },
      { ...found, zones: [{ ...zone, clue: { text: 'x', sense: 'sound', feet: 20 } }] },
      { ...found, zones: [{ ...zone, clue: { text: 3, sense: 'sound' } }] },
      { ...found, zones: [{ ...zone, clue: null }] },
      { ...whole, zones: [{ ...whole0, clue: { text: 'x', sense: 'sound' } }] },
      { ...whole, zones: [{ ...whole0, clue: { text: 'x', sense: 'sound', feet: 1.5 } }] },
    ]) {
      expect(secretsAnswerFromJson(raw)).toBeNull();
    }
  });

  test('refuses what is not exactly one of them', () => {
    const zone = found.zones[0];
    const whole0 = whole.zones[0];
    for (const raw of [
      null,
      'found',
      {},
      { ...found, view: 'party' },
      { ...found, view: undefined },
      { ...found, extra: 1 },
      { ...found, version: 1.5 },
      { ...found, viewer: 3 },
      { ...found, zones: {} },
      { ...found, zones: [{ ...zone, kind: 'door' }] },
      { ...found, zones: [{ ...zone, name: 'Nota' }] },
      { ...found, zones: [{ ...zone, cells: ['a'] }] },
      { ...found, zones: [{ id: 'z' }] },
      { ...whole, zones: [{ ...whole0, name: 3 }] },
      { ...whole, zones: [{ ...whole0, dc: 'x' }] },
      { ...whole, zones: [{ ...whole0, skillId: 3 }] },
      { ...whole, zones: [{ ...whole0, marks: [{ tokenId: 't', score: 1, dc: 1 }] }] },
      { ...whole, zones: [{ ...whole0, marks: [{ tokenId: 't', score: 1, dc: 1, found: 'sí' }] }] },
      { ...whole, zones: [{ ...found.zones[0] }] },
    ]) {
      expect(secretsAnswerFromJson(raw)).toBeNull();
    }
  });
});

describe('routeAnswerFromJson', () => {
  test('reads the cells of a route in order, or none', () => {
    expect(
      routeAnswerFromJson({
        route: [
          { x: 1, y: 2 },
          { x: 0, y: 0 },
        ],
      }),
    ).toStrictEqual({
      route: [
        { x: 1, y: 2 },
        { x: 0, y: 0 },
      ],
    });
    expect(routeAnswerFromJson({ route: [] })).toStrictEqual({ route: [] });
  });

  test('ignores fields a newer function may add', () => {
    expect(routeAnswerFromJson({ route: [], version: 3 })).toStrictEqual({ route: [] });
  });

  test.each([
    ['null', null],
    ['no route', {}],
    ['a route that is no list', { route: 5 }],
    ['a cell that is no cell', { route: [{ x: 1 }] }],
    ['a cell with more than a cell has', { route: [{ x: 1, y: 2, z: 3 }] }],
  ])('refuses %s', (_, raw) => {
    expect(routeAnswerFromJson(raw)).toBeNull();
  });
});

describe('secretActAnswerFromJson', () => {
  test('reads any object as done, and nothing else', () => {
    expect(secretActAnswerFromJson({})).toStrictEqual({});
    expect(secretActAnswerFromJson({ extra: 1 })).toStrictEqual({});
    for (const raw of [null, 'ok', 3, undefined]) expect(secretActAnswerFromJson(raw)).toBeNull();
  });
});

describe('searchAnswerFromJson', () => {
  const found = { version: 3, total: 14, natural: 12, found: true };

  test('reads a search, with or without the mark of a replay', () => {
    expect(searchAnswerFromJson(found)).toStrictEqual(found);
    expect(searchAnswerFromJson({ ...found, replayed: true })).toStrictEqual({
      ...found,
      replayed: true,
    });
  });

  test('is null for anything else', () => {
    expect(searchAnswerFromJson({ version: 3 })).toBeNull();
    expect(searchAnswerFromJson({ ...found, extra: 1 })).toBeNull();
    expect(searchAnswerFromJson({ ...found, found: 'yes' })).toBeNull();
    expect(searchAnswerFromJson(null)).toBeNull();
  });
});

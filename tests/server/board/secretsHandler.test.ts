import { describe, expect, test } from 'vitest';
import type { GridMap, Zone } from '../../../src/domain/board/GridMap';
import type { StoredMark } from '../../../src/server/board/ports';
import { createSecretsHandler, projectSecrets } from '../../../src/server/board/secretsHandler';
import { openMap } from '../../domain/board/moveFixtures';
import { createFakeBoardStore } from '../../fakes/fakeBoardStore';
import { BOARD, board, boardToken, FOE, T1, T2 } from './boardFixtures';

const ANA = 'd0000000-0000-4000-8000-000000000001';
const BEN = 'd0000000-0000-4000-8000-000000000002';
const DAN = 'd0000000-0000-4000-8000-000000000003';
const COPY = 'a0000000-0000-4000-8000-000000000009';

const zone = (id: string, kind: Zone['kind'], dc: number | null, cells: number[]): Zone => ({
  id,
  kind,
  name: `Nombre de ${id}`,
  dc,
  skillId: kind === 'secret' ? 'investigation' : null,
  cells,
});

const map = (): GridMap => ({
  ...openMap(8, 8),
  zones: [
    zone('losa', 'trap', 15, [10, 11]),
    zone('puerta', 'secret', 12, [20]),
    zone('grieta', 'secret', 10, [40]),
    zone('aviso', 'trigger', null, [30]),
    zone('sala', 'area', null, [10, 11, 20, 30]),
  ],
});

const mark = (zoneId: string, tokenId: string, score: number, dc: number): StoredMark => ({
  zoneId,
  tokenId,
  score,
  dc,
  found: score >= dc,
});

function setup(active = true) {
  const store = createFakeBoardStore(
    board(
      {
        active,
        tokens: [
          boardToken({ id: T1, ownerId: ANA }),
          boardToken({ id: T2, ownerId: BEN }),
          boardToken({ id: COPY, ownerId: ANA, copyOf: T1 }),
          boardToken({ id: FOE, side: 'foe', ownerId: null }),
        ],
      },
      map(),
    ),
  );
  store.setRole(ANA, 'player');
  store.setRole(BEN, 'player');
  store.setRole('gm', 'gm');
  store.setRole(DAN, 'player');
  store.marks = [
    mark('losa', T1, 16, 15),
    mark('puerta', T1, 9, 12),
    mark('puerta', T2, 14, 12),
    mark('losa', COPY, 20, 15),
    mark('losa', FOE, 20, 15),
    mark('grieta', COPY, 15, 10),
    mark('grieta', FOE, 15, 10),
    mark('desaparecida', T1, 20, 10),
  ];
  const handle = createSecretsHandler({ store, roles: store, seats: store });
  return {
    store,
    ask: (user: string, viewer: string = 'party', boardId: string = BOARD) =>
      handle(user, { boardId, viewer }),
  };
}

describe('the secrets a player is told', () => {
  test('are the zones that their own tokens found, as id, kind and cells and nothing else', async () => {
    const { ask } = setup();
    expect(await ask(ANA)).toStrictEqual({
      ok: true,
      version: 7,
      viewer: 'party',
      view: 'found',
      zones: [{ id: 'losa', kind: 'trap', cells: [10, 11] }],
    });
    expect(await ask(BEN)).toStrictEqual({
      ok: true,
      version: 7,
      viewer: 'party',
      view: 'found',
      zones: [{ id: 'puerta', kind: 'secret', cells: [20] }],
    });
  });

  test('are none for a player whose tokens found nothing, said as it is said of a board without secrets', async () => {
    const { ask, store } = setup();
    const quiet = await ask(DAN);
    store.board.map = { ...store.board.map, zones: [] };
    store.marks = [];
    expect(await ask(DAN)).toStrictEqual(quiet);
    expect(quiet).toMatchObject({ ok: true, view: 'found', zones: [] });
  });

  test('never carry what was not found, a name, a difficulty, a score or a skill', async () => {
    const { ask } = setup();
    const text = JSON.stringify([await ask(ANA), await ask(BEN), await ask(DAN)]);
    for (const secret of [
      'Nombre',
      'grieta',
      'investigation',
      '"dc"',
      'score',
      'aviso',
      'sala',
      'marks',
    ]) {
      expect(text).not.toContain(secret);
    }
    expect(text).not.toContain(COPY);
  });

  test.each([
    ['as the game master', 'gm'],
    ['as another person', BEN],
    ['as nobody known', DAN],
  ])('are not asked %s', async (_, viewer) => {
    const { ask } = setup();
    expect(await ask(ANA, viewer)).toStrictEqual({ ok: false, error: 'board_not_found' });
  });

  test('are not given of a board that is not the active one, nor to someone outside the table', async () => {
    expect(await setup(false).ask(ANA)).toStrictEqual({ ok: false, error: 'board_not_found' });
    expect(await setup().ask('stranger')).toStrictEqual({ ok: false, error: 'board_not_found' });
    expect(await setup().ask(ANA, 'party', 'b0000000-0000-4000-8000-0000000000ff')).toStrictEqual({
      ok: false,
      error: 'board_not_found',
    });
  });

  test('are not given for a request that is not one', async () => {
    const { store } = setup();
    const handle = createSecretsHandler({ store, roles: store, seats: store });
    for (const body of [null, 'x', {}, { boardId: BOARD }, { boardId: BOARD, viewer: 'all' }]) {
      expect(await handle(ANA, body)).toStrictEqual({ ok: false, error: 'invalid_request' });
    }
  });
});

describe('the secrets the game master reads', () => {
  test('as gm are every zone that hides something, with its difficulty and every mark', async () => {
    const { ask } = setup();
    const reply = await ask('gm', 'gm');
    expect(reply).toStrictEqual({
      ok: true,
      version: 7,
      viewer: 'gm',
      view: 'gm',
      zones: [
        {
          id: 'losa',
          kind: 'trap',
          name: 'Nombre de losa',
          dc: 15,
          skillId: null,
          cells: [10, 11],
          marks: [
            { tokenId: T1, score: 16, dc: 15, found: true },
            { tokenId: COPY, score: 20, dc: 15, found: true },
            { tokenId: FOE, score: 20, dc: 15, found: true },
          ],
        },
        {
          id: 'puerta',
          kind: 'secret',
          name: 'Nombre de puerta',
          dc: 12,
          skillId: 'investigation',
          cells: [20],
          marks: [
            { tokenId: T1, score: 9, dc: 12, found: false },
            { tokenId: T2, score: 14, dc: 12, found: true },
          ],
        },
        {
          id: 'grieta',
          kind: 'secret',
          name: 'Nombre de grieta',
          dc: 10,
          skillId: 'investigation',
          cells: [40],
          marks: [
            { tokenId: COPY, score: 15, dc: 10, found: true },
            { tokenId: FOE, score: 15, dc: 10, found: true },
          ],
        },
        {
          id: 'aviso',
          kind: 'trigger',
          name: 'Nombre de aviso',
          dc: null,
          skillId: null,
          cells: [30],
          marks: [],
          stepped: [],
        },
      ],
    });
  });

  test('as the party are what the whole party found, the copies and the foes left out', async () => {
    const { ask } = setup();
    expect(await ask('gm')).toStrictEqual({
      ok: true,
      version: 7,
      viewer: 'party',
      view: 'found',
      zones: [
        { id: 'losa', kind: 'trap', cells: [10, 11] },
        { id: 'puerta', kind: 'secret', cells: [20] },
      ],
    });
  });

  test('as a person are what the tokens of that person found', async () => {
    const { ask } = setup();
    expect(await ask('gm', ANA)).toMatchObject({
      viewer: ANA,
      view: 'found',
      zones: [{ id: 'losa' }],
    });
    expect(await ask('gm', BEN)).toMatchObject({ zones: [{ id: 'puerta' }] });
    expect(await ask('gm', DAN)).toMatchObject({ zones: [] });
  });

  test('as a holder of a person seat are asked for, and as a stranger are not', async () => {
    const { ask, store } = setup();
    const SEAT = 'd0000000-0000-4000-8000-000000000009';
    expect(await ask('gm', SEAT)).toStrictEqual({ ok: false, error: 'player_not_found' });
    store.seat(SEAT);
    expect(await ask('gm', SEAT)).toMatchObject({ ok: true, viewer: SEAT, zones: [] });
  });
});

describe('projectSecrets', () => {
  const zones = map().zones;

  test('leaves out a zone found by tokens that are not in the scope, and the marks of zones that are gone', () => {
    const marks = [mark('losa', T1, 16, 15), mark('desaparecida', T1, 20, 10)];
    expect(projectSecrets({ zones }, marks, { tokenIds: new Set([T2]) })).toStrictEqual({
      view: 'found',
      zones: [],
    });
    expect(projectSecrets({ zones }, marks, { tokenIds: new Set([T1]) }).zones).toHaveLength(1);
  });

  test('never names an area, even one that holds a found zone', () => {
    const area = zone('sala', 'area', 10, [10]);
    expect(
      projectSecrets({ zones: [area] }, [mark('sala', T1, 20, 10)], { tokenIds: new Set([T1]) }),
    ).toStrictEqual({ view: 'found', zones: [] });
    expect(projectSecrets({ zones: [area] }, [], 'gm')).toStrictEqual({ view: 'gm', zones: [] });
  });

  test('copies the cells, so that nothing written to the answer reaches the map', () => {
    const [found] = projectSecrets({ zones }, [mark('losa', T1, 16, 15)], {
      tokenIds: new Set([T1]),
    }).zones;
    expect(found?.cells).not.toBe(zones[0]?.cells);
    const [whole] = projectSecrets({ zones }, [], 'gm').zones;
    expect(whole?.cells).not.toBe(zones[0]?.cells);
  });
});

describe('the clues of what the map hides', () => {
  const clue = { text: 'Un olor a azufre', sense: 'smell', feet: 25 } as const;
  const hissing = { text: 'Un siseo tras el muro', sense: 'sound', feet: 15 } as const;
  const clued = (): Zone[] => [
    { ...zone('losa', 'trap', 15, [10, 11]), clue },
    { ...zone('puerta', 'secret', 12, [20]), clue: hissing },
    zone('grieta', 'secret', 10, [40]),
  ];

  test('go with a zone that was found as its words and its sense, and not how far it reaches', () => {
    const marks = [mark('losa', T1, 16, 15), mark('grieta', T1, 12, 10)];
    expect(projectSecrets({ zones: clued() }, marks, { tokenIds: new Set([T1]) })).toStrictEqual({
      view: 'found',
      zones: [
        { id: 'losa', kind: 'trap', cells: [10, 11], clue: { text: clue.text, sense: 'smell' } },
        { id: 'grieta', kind: 'secret', cells: [40] },
      ],
    });
  });

  test('never go with a zone that was missed: nothing of it is in the answer, the words, the sense or the distance', () => {
    const marks = [mark('losa', T1, 9, 15), mark('puerta', T1, 12, 12)];
    const answer = projectSecrets({ zones: clued() }, marks, { tokenIds: new Set([T1]) });
    expect(answer).toStrictEqual({
      view: 'found',
      zones: [
        {
          id: 'puerta',
          kind: 'secret',
          cells: [20],
          clue: { text: hissing.text, sense: 'sound' },
        },
      ],
    });
    const text = JSON.stringify(answer);
    for (const secret of [clue.text, 'smell', '"feet"', '25', '15', 'azufre']) {
      expect(text).not.toContain(secret);
    }
  });

  test('are the same for a player whose tokens missed every clue as when the map has none', () => {
    const marks = [mark('losa', T1, 9, 15), mark('puerta', T1, 9, 12)];
    const scope = { tokenIds: new Set([T1]) };
    const plain = clued().map(({ clue: _clue, ...rest }) => rest);
    expect(projectSecrets({ zones: clued() }, marks, scope)).toStrictEqual(
      projectSecrets({ zones: plain }, marks, scope),
    );
  });

  test('are all told to the game master looking as the game master, with the distance', () => {
    const { zones } = projectSecrets({ zones: clued() }, [], 'gm');
    expect(zones.map((z) => ('clue' in z ? z.clue : undefined))).toStrictEqual([
      clue,
      hissing,
      undefined,
    ]);
    expect(Object.hasOwn(zones[2] ?? {}, 'clue')).toBe(false);
  });

  test('are copied, so that nothing written to the answer reaches the map', () => {
    const zones = clued();
    const [whole] = projectSecrets({ zones }, [], 'gm').zones;
    expect(whole && 'clue' in whole ? whole.clue : null).not.toBe(clue);
    const [found] = projectSecrets({ zones }, [mark('losa', T1, 16, 15)], {
      tokenIds: new Set([T1]),
    }).zones;
    expect(found && 'clue' in found ? found.clue : null).not.toBe(zones[0]?.clue);
  });
});

describe('the traps and the zones that warn', () => {
  const TRAP = {
    abilityId: 'dex',
    dc: 13,
    damage: '2d10',
    damageTypeId: 'bludgeoning',
    halfOnSuccess: true,
    conditionId: null,
    rearms: false,
  } as const;
  const trapped = (): Zone[] => [
    { ...zone('losa', 'trap', 15, [10, 11]), trap: TRAP },
    zone('vieja', 'trap', 15, [12]),
    zone('aviso', 'trigger', null, [30]),
  ];
  const states = (...zoneIds: string[]) =>
    zoneIds.map((zoneId) => ({
      zoneId,
      armed: false,
      timesSprung: 1,
      pendingTokenId: null,
      pendingKey: null,
    }));

  test('tell the game master of each trap whether it is armed, how often it went off and whether its effect is left to do', () => {
    const read = {
      states: [
        { zoneId: 'losa', armed: false, timesSprung: 2, pendingTokenId: T1, pendingKey: 'k' },
        { zoneId: 'vieja', armed: false, timesSprung: 1, pendingTokenId: null, pendingKey: null },
      ],
      stepped: [
        { zoneId: 'aviso', tokenId: T1 },
        { zoneId: 'aviso', tokenId: T2 },
        { zoneId: 'losa', tokenId: T1 },
      ],
    };
    const { zones } = projectSecrets({ zones: trapped() }, [], 'gm', read);
    expect(zones.map((z) => ('trap' in z ? z.trap : undefined))).toStrictEqual([
      { armed: false, timesSprung: 2, pending: true },
      undefined,
      undefined,
    ]);
    expect(zones.map((z) => ('stepped' in z ? z.stepped : undefined))).toStrictEqual([
      undefined,
      undefined,
      [T1, T2],
    ]);
  });

  test('say a trap that never went off is armed, and a trigger nobody stepped on has no one on it', () => {
    const { zones } = projectSecrets({ zones: trapped() }, [], 'gm');
    expect(zones.map((z) => ('trap' in z ? z.trap : undefined))[0]).toStrictEqual({
      armed: true,
      timesSprung: 0,
      pending: false,
    });
    expect(zones.map((z) => ('stepped' in z ? z.stepped : undefined))[2]).toStrictEqual([]);
  });

  test('are never told to a player, not even the definition of the trap', () => {
    const read = { states: states('losa'), stepped: [{ zoneId: 'aviso', tokenId: T1 }] };
    const answer = projectSecrets({ zones: trapped() }, [], { tokenIds: new Set([T1]) }, read);
    const text = JSON.stringify(answer);
    for (const secret of [
      'bludgeoning',
      'dex',
      'armed',
      'timesSprung',
      'stepped',
      'aviso',
      '2d10',
    ]) {
      expect(text).not.toContain(secret);
    }
  });

  test('show a trap that went off to everybody, where it is, as one that was found, and not one that did not', () => {
    const read = { states: states('losa', 'vieja'), stepped: [] };
    for (const scope of [{ tokenIds: new Set<string>() }, { tokenIds: new Set([T2]) }]) {
      expect(projectSecrets({ zones: trapped() }, [], scope, read)).toStrictEqual({
        view: 'found',
        zones: [{ id: 'losa', kind: 'trap', cells: [10, 11] }],
      });
    }
    const never = { states: [{ ...states('losa')[0], timesSprung: 0 }], stepped: [] } as never;
    expect(
      projectSecrets({ zones: trapped() }, [], { tokenIds: new Set<string>() }, never).zones,
    ).toStrictEqual([]);
  });

  test('do not give away the words of a clue to those whose tokens did not find the trap that went off', () => {
    const clue = { text: 'Un olor a azufre', sense: 'smell', feet: 25 } as const;
    const zones: Zone[] = [{ ...zone('losa', 'trap', 15, [10]), trap: TRAP, clue }];
    const read = { states: states('losa'), stepped: [] };
    const missed = projectSecrets(
      { zones },
      [mark('losa', T1, 5, 15)],
      { tokenIds: new Set([T1]) },
      read,
    );
    expect(missed.zones).toStrictEqual([{ id: 'losa', kind: 'trap', cells: [10] }]);
    const found = projectSecrets(
      { zones },
      [mark('losa', T1, 16, 15)],
      { tokenIds: new Set([T1]) },
      read,
    );
    expect(found.zones).toStrictEqual([
      { id: 'losa', kind: 'trap', cells: [10], clue: { text: clue.text, sense: 'smell' } },
    ]);
  });

  test('are read with the board, and the answer is the plain one when the read fails or there is none', async () => {
    const { store, ask } = setup();
    store.board.map = { ...store.board.map, zones: trapped() };
    const states = {
      read: async () => {
        throw new Error('trap lookup failed');
      },
      settle: async () => undefined,
      act: async () => true,
    };
    const handle = createSecretsHandler({ store, roles: store, seats: store, traps: states });
    const failing = await handle('gm', { boardId: BOARD, viewer: 'gm' });
    expect(failing).toMatchObject({ ok: true, view: 'gm' });
    expect(failing.ok && failing.view === 'gm' && failing.zones[0]?.trap).toStrictEqual({
      armed: true,
      timesSprung: 0,
      pending: false,
    });
    expect(await ask('gm', 'gm')).toMatchObject({ ok: true });
  });
});

import { describe, expect, test } from 'vitest';
import type { GridMap } from '../../../src/domain/board/GridMap';
import type { StoredMark } from '../../../src/server/board/ports';
import { createSecretsHandler, projectSecrets } from '../../../src/server/board/secretsHandler';
import { openMap } from '../../domain/board/moveFixtures';
import { createFakeBoardStore } from '../../fakes/fakeBoardStore';
import { BOARD, board, boardToken, T1, T2 } from './boardFixtures';

const ANA = 'd0000000-0000-4000-8000-000000000001';
const BEN = 'd0000000-0000-4000-8000-000000000002';
const COPY = 'a0000000-0000-4000-8000-000000000009';
const WOLF = 'a0000000-0000-4000-8000-0000000000a1';
const BEAR = 'a0000000-0000-4000-8000-0000000000a2';
const OWL = 'a0000000-0000-4000-8000-0000000000a3';

const PLACES: Readonly<Record<string, number[]>> = { [WOLF]: [11], [BEAR]: [21, 22, 29, 30] };

const mark = (
  zoneId: string,
  tokenId: string,
  score: number,
  dc: number,
  cells = PLACES[zoneId],
): StoredMark => ({
  ...(cells && { cells }),
  zoneId,
  tokenId,
  score,
  dc,
  found: score >= dc,
});

const hider = (id: string, label: string, overrides = {}) =>
  boardToken({
    id,
    side: 'foe',
    ownerId: null,
    label,
    hidden: true,
    noticeDc: 12,
    x: 3,
    y: 1,
    ...overrides,
  });

function setup(marks: StoredMark[] = [], extra = [hider(WOLF, 'Lobo')]) {
  const map: GridMap = { ...openMap(8, 8), zones: [] };
  const store = createFakeBoardStore(
    board(
      {
        tokens: [
          boardToken({ id: T1, ownerId: ANA }),
          boardToken({ id: T2, ownerId: BEN }),
          boardToken({ id: COPY, ownerId: ANA, copyOf: T1 }),
          ...extra,
        ],
      },
      map,
    ),
  );
  store.setRole(ANA, 'player');
  store.setRole(BEN, 'player');
  store.setRole('gm', 'gm');
  store.marks = marks;
  const handle = createSecretsHandler({ store, roles: store, seats: store });
  return {
    store,
    ask: (user: string, viewer = 'party') => handle(user, { boardId: BOARD, viewer }),
  };
}

describe('a creature that hides and was noticed, as a player is told', () => {
  test('is something that stirs where it is, as an id made up for the answer and its cells, and nothing else', async () => {
    const { ask } = setup([mark(WOLF, T1, 12, 12)]);
    expect(await ask(ANA)).toStrictEqual({
      ok: true,
      version: 7,
      viewer: 'party',
      view: 'found',
      zones: [],
      stirs: [{ id: 'stir-0', cells: [11] }],
    });
  });

  test('is told only to the person whose token noticed it, and to nobody for a token that missed it', async () => {
    const { ask } = setup([mark(WOLF, T1, 12, 12), mark(WOLF, T2, 11, 12)]);
    expect(await ask(BEN)).toStrictEqual({
      ok: true,
      version: 7,
      viewer: 'party',
      view: 'found',
      zones: [],
    });
  });

  test('is said, for what has not been noticed, as it is said of a board with nothing hiding', async () => {
    const quiet = await setup([], []).ask(ANA);
    for (const world of [
      setup([]),
      setup([mark(WOLF, T1, 11, 12)]),
      setup([mark(WOLF, T1, 12, 12)], [hider(WOLF, 'Lobo', { hidden: false })]),
      setup([mark(WOLF, T1, 12, 12)], [hider(WOLF, 'Lobo', { noticeDc: null })]),
    ]) {
      expect(await world.ask(ANA)).toStrictEqual(quiet);
    }
  });

  test('is judged by the difficulty it has now, whatever it was when the score was written', async () => {
    const { ask, store } = setup([mark(WOLF, T1, 10, 8)], [hider(WOLF, 'Lobo', { noticeDc: 8 })]);
    expect(await ask(ANA)).toMatchObject({ stirs: [{ id: 'stir-0' }] });
    store.board.tokens = store.board.tokens.map((token) =>
      token.id === WOLF ? { ...token, noticeDc: 11 } : token,
    );
    expect(await ask(ANA)).not.toHaveProperty('stirs');
    store.board.tokens = store.board.tokens.map((token) =>
      token.id === WOLF ? { ...token, noticeDc: 10 } : token,
    );
    expect(await ask(ANA)).toHaveProperty('stirs');
  });

  test('counts the tokens of the person and not a copy of them', async () => {
    const { ask } = setup([mark(WOLF, COPY, 20, 12)]);
    expect(await ask(ANA)).not.toHaveProperty('stirs');
  });

  test('stays where it was noticed when the creature moves on', async () => {
    const { ask } = setup([mark(WOLF, T1, 12, 12)], [hider(WOLF, 'Lobo', { x: 6, y: 6 })]);
    expect(await ask(ANA)).toMatchObject({ stirs: [{ id: 'stir-0', cells: [11] }] });
    expect(await ask('gm', 'gm')).toMatchObject({ hiding: [{ cells: [54] }] });
  });

  test('is one place, however many tokens of the person noticed it there, and two if they noticed it apart', async () => {
    const twice = setup([mark(WOLF, T1, 12, 12), mark(WOLF, T2, 12, 12)]);
    expect(await twice.ask('gm', 'party')).toMatchObject({ stirs: [{ cells: [11] }] });
    const apart = setup([mark(WOLF, T1, 12, 12), mark(WOLF, T2, 12, 12, [3])]);
    expect(await apart.ask('gm', 'party')).toMatchObject({
      stirs: [
        { id: 'stir-0', cells: [3] },
        { id: 'stir-1', cells: [11] },
      ],
    });
  });

  test('is not told when the mark holds no place, even if its score would be enough now', async () => {
    const { cells: _, ...placeless } = mark(WOLF, T1, 12, 20);
    expect(await setup([placeless]).ask(ANA)).not.toHaveProperty('stirs');
  });

  test('is not told of a zone of the map that was found', async () => {
    const { ask } = setup([mark('losa', T1, 20, 12)]);
    expect(await ask(ANA)).not.toHaveProperty('stirs');
  });

  test('makes up one id for each, in the order of the board and whichever has been noticed first', async () => {
    const bear = hider(BEAR, 'Oso', { x: 5, y: 2, size: 2, noticeDc: 9 });
    const { ask } = setup(
      [mark(BEAR, T1, 9, 9), mark(WOLF, T1, 12, 12), mark(OWL, T1, 9, 9)],
      [bear, hider(WOLF, 'Lobo')],
    );
    expect(await ask(ANA)).toMatchObject({
      stirs: [
        { id: 'stir-0', cells: [11] },
        { id: 'stir-1', cells: [21, 22, 29, 30] },
      ],
    });
  });

  test('is not told of a creature for what a token made of another one', async () => {
    const bear = hider(BEAR, 'Oso', { x: 5, y: 2, size: 2, noticeDc: 9 });
    const { ask } = setup([mark(BEAR, T1, 20, 9)], [bear, hider(WOLF, 'Lobo')]);
    expect(await ask(ANA)).toMatchObject({ stirs: [{ id: 'stir-0', cells: [21, 22, 29, 30] }] });
  });

  test('never carries its name, its id, its difficulty or a score, whoever is told', async () => {
    const { ask } = setup([mark(WOLF, T1, 12, 12), mark(WOLF, T2, 20, 12)]);
    const text = JSON.stringify([await ask(ANA), await ask(BEN), await ask('gm', 'party')]);
    for (const secret of ['Lobo', WOLF, 'score', '"dc"', 'marks', 'tokenId', 'noticeDc']) {
      expect(text).not.toContain(secret);
    }
  });

  test('is told to the game master who looks as the party or as a person in the same way', async () => {
    const { ask } = setup([mark(WOLF, T1, 12, 12)]);
    expect(await ask('gm', 'party')).toMatchObject({ view: 'found', stirs: [{ cells: [11] }] });
    expect(await ask('gm', ANA)).toMatchObject({ view: 'found', stirs: [{ cells: [11] }] });
    expect(await ask('gm', BEN)).not.toHaveProperty('stirs');
  });
});

describe('a creature that hides, as the game master is told', () => {
  test('is its token, its name, its difficulty and its place, with what each token made of it against that difficulty', async () => {
    const { ask } = setup([mark(WOLF, T1, 12, 8), mark(WOLF, T2, 11, 8)]);
    expect(await ask('gm', 'gm')).toStrictEqual({
      ok: true,
      version: 7,
      viewer: 'gm',
      view: 'gm',
      zones: [],
      hiding: [
        {
          tokenId: WOLF,
          name: 'Lobo',
          dc: 12,
          cells: [11],
          marks: [
            { tokenId: T1, score: 12, dc: 12, found: true },
            { tokenId: T2, score: 11, dc: 12, found: false },
          ],
        },
      ],
    });
  });

  test('holds only the marks of its own, however many creatures there are', async () => {
    const bear = hider(BEAR, 'Oso', { x: 5, y: 2, size: 2, noticeDc: 9 });
    const { ask } = setup(
      [mark(WOLF, T1, 12, 12), mark(BEAR, T2, 9, 9)],
      [hider(WOLF, 'Lobo'), bear],
    );
    const answer = await ask('gm', 'gm');
    expect(
      answer.ok &&
        answer.view === 'gm' &&
        answer.hiding?.map(({ name, marks }) => [name, marks.map(({ tokenId }) => tokenId)]),
    ).toStrictEqual([
      ['Lobo', [T1]],
      ['Oso', [T2]],
    ]);
  });

  test('is there before anybody went near it, without marks, and is not there when it is shown or has no difficulty', async () => {
    expect(await setup().ask('gm', 'gm')).toMatchObject({
      hiding: [{ tokenId: WOLF, marks: [] }],
    });
    for (const change of [{ hidden: false }, { noticeDc: null }]) {
      expect(await setup([], [hider(WOLF, 'Lobo', change)]).ask('gm', 'gm')).not.toHaveProperty(
        'hiding',
      );
    }
  });

  test('is not said at all of a board where nothing hides', async () => {
    expect(await setup([], []).ask('gm', 'gm')).not.toHaveProperty('hiding');
  });
});

describe('projectSecrets without creatures that hide', () => {
  test('tells none of them', () => {
    expect(projectSecrets({ zones: [] }, [], 'gm')).toStrictEqual({ view: 'gm', zones: [] });
    expect(projectSecrets({ zones: [] }, [], { tokenIds: new Set([T1]) })).toStrictEqual({
      view: 'found',
      zones: [],
    });
  });
});

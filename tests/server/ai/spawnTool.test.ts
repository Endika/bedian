import { describe, expect, test } from 'vitest';
import type { GridMap } from '../../../src/domain/board/GridMap';
import type { ToolCall } from '../../../src/server/ai/gmPorts';
import { createSpawnTool } from '../../../src/server/ai/spawnTool';
import { createPlaceManyHandler } from '../../../src/server/board/placeManyHandler';
import { openMap, withWall } from '../../domain/board/moveFixtures';
import { boardToken, T1, table, visionFor } from '../board/boardFixtures';

const NEW = 'a9000000-0000-4000-8000-000000000001';
const CREATURES: Record<string, { id: string; sizes: string[]; speaks: boolean }> = {
  Bandido: { id: 'bandit', sizes: ['medium'], speaks: true },
  Ogro: { id: 'ogre', sizes: ['large'], speaks: true },
  Lobo: { id: 'wolf', sizes: ['medium'], speaks: false },
};

function setup(map: GridMap = { ...openMap(8, 8), fog: false }) {
  const party = boardToken({ id: T1, label: 'Ana', side: 'party', x: 0, y: 0 });
  const store = table({ tokens: [party] }, map);
  const asked: string[][] = [];
  const spawn = createSpawnTool({
    creatureCalled: async (profileId, name) => {
      asked.push([profileId, name]);
      return CREATURES[name] ?? null;
    },
    placeMany: createPlaceManyHandler({
      store,
      roles: store,
      roster: store,
      bestiary: store,
      visionFor,
      ambientScripts: new Set(),
      newId: () => NEW,
    }),
  });
  const run = async (args: ToolCall['args'], userId = 'gm') => {
    const board = await store.load(store.board.id);
    if (!board) throw new Error('no board');
    return spawn(
      { userId, campaignId: board.campaignId, boardId: board.id },
      { id: 'c1', name: 'spawn_token', args: { x: 3, y: 3, ...args } },
      board,
    );
  };
  const placed = () => store.board.tokens.filter(({ id }) => id !== T1);
  return { run, placed, asked };
}

describe('spawn_token', () => {
  test('puts a foe in plain sight where it is asked, made from its creature', async () => {
    const { run, placed, asked } = setup();
    expect(await run({ side: 'foe', label: 'Rufo', creature: 'Bandido' })).toStrictEqual({
      id: 'c1',
      name: 'spawn_token',
      ok: true,
      data: { tokenId: NEW, inSight: true, x: 3, y: 3, maySpeak: true },
    });
    expect(asked).toStrictEqual([['srd-5.2', 'Bandido']]);
    expect(placed()).toMatchObject([
      {
        id: NEW,
        label: 'Rufo',
        side: 'foe',
        monsterId: 'bandit',
        category: 'medium',
        speedFeet: 30,
        hidden: false,
        x: 3,
        y: 3,
      },
    ]);
  });

  test('puts somebody neutral of no creature, who may speak', async () => {
    const { run, placed, asked } = setup();
    expect(await run({ side: 'neutral', label: 'Tilda' })).toMatchObject({
      ok: true,
      data: { maySpeak: true },
    });
    expect(asked).toStrictEqual([]);
    expect(placed()).toMatchObject([{ side: 'neutral', monsterId: null, category: 'medium' }]);
  });

  test('gives whoever it puts the face the call picks', async () => {
    const { run, placed } = setup();
    await run({ side: 'neutral', label: 'Tilda', portrait: 'gente-tabernera' });
    expect(placed()).toMatchObject([{ defaultPortrait: 'gente-tabernera' }]);
  });

  test('gives a big one its size, and says who cannot speak', async () => {
    const ogre = setup();
    await ogre.run({ side: 'foe', label: 'Bruto', creature: 'Ogro' });
    expect(ogre.placed()).toMatchObject([{ category: 'large', size: 2 }]);
    const wolf = setup();
    expect(await wolf.run({ side: 'foe', label: 'Gris', creature: 'Lobo' })).toMatchObject({
      data: { maySpeak: false },
    });
  });

  test('stands beside the cell when somebody is on it', async () => {
    const { run, placed } = setup();
    expect(await run({ side: 'neutral', label: 'Tilda', x: 0, y: 0 })).toMatchObject({ ok: true });
    expect(placed()).toMatchObject([{ x: 1, y: 0 }]);
  });

  test('does not tell where one out of sight stands', async () => {
    const walled = withWall(
      { ...openMap(3, 1), fog: true, ambientLight: 'bright' },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
    );
    const { run, placed } = setup(walled);
    expect((await run({ side: 'neutral', label: 'Tilda', x: 2, y: 0 })).data).toStrictEqual({
      tokenId: NEW,
      inSight: false,
      maySpeak: true,
    });
    expect(placed()).toMatchObject([{ x: 2, y: 0 }]);
  });

  test.each([
    [
      'somebody of that name',
      { side: 'neutral', label: 'ANA' },
      'already_on_board',
      `token ${T1} of the board`,
    ],
    [
      'a creature the rules lack',
      { side: 'foe', label: 'Rufo', creature: 'Trasno' },
      'creature_not_found',
      'the rules have no creature',
    ],
    [
      'a foe of no creature',
      { side: 'foe', label: 'Rufo' },
      'foe_needs_creature',
      'a foe needs "creature"',
    ],
    ['a cell off the map', { side: 'neutral', label: 'Tilda', x: 8 }, 'no_room', undefined],
  ])('refuses %s, and puts nobody', async (_name, args, code, detail) => {
    const { run, placed } = setup();
    const refused = await run(args);
    expect(refused).toMatchObject({ ok: false, code, data: {} });
    if (refused.ok) throw new Error('expected a refusal');
    if (detail === undefined) expect(refused.detail).toBeUndefined();
    else expect(refused.detail).toContain(detail);
    expect(placed()).toStrictEqual([]);
  });

  test('says why the board refuses it', async () => {
    const { run, placed } = setup();
    expect(await run({ side: 'neutral', label: 'Tilda' }, 'someone-else')).toMatchObject({
      ok: false,
      code: 'board_not_found',
    });
    expect(placed()).toStrictEqual([]);
  });
});

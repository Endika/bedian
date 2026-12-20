import { describe, expect, test } from 'vitest';
import type { Trap, Zone } from '../../../src/domain/board/GridMap';
import type { TrapRead } from '../../../src/server/board/ports';
import { createSecretActHandler } from '../../../src/server/board/secretActHandler';
import { createTrapFinisher } from '../../../src/server/board/trapFinish';
import { openMap } from '../../domain/board/moveFixtures';
import { createFakeBoardStore } from '../../fakes/fakeBoardStore';
import { createFakeTraps } from '../../fakes/fakeTrapStates';
import { BOARD, board, boardToken, FOE, T1, T2 } from './boardFixtures';

const TRAP: Trap = {
  abilityId: 'dex',
  dc: 13,
  damage: '2d10',
  damageTypeId: 'bludgeoning',
  halfOnSuccess: true,
  conditionId: null,
  rearms: false,
};

const zones: Zone[] = [
  { id: 'losa', kind: 'trap', name: 'Losa', dc: 12, skillId: null, cells: [9], trap: TRAP },
  { id: 'vieja', kind: 'trap', name: 'Vieja', dc: 12, skillId: null, cells: [10] },
  { id: 'sin-cd', kind: 'secret', name: 'Hueco', dc: null, skillId: null, cells: [11] },
  { id: 'sala', kind: 'area', name: 'Sala', dc: null, skillId: null, cells: [12] },
];

function setup(read: TrapRead = { states: [], stepped: [] }) {
  const store = createFakeBoardStore(
    board(
      {
        tokens: [
          boardToken({ id: T1, ownerId: 'u1' }),
          boardToken({ id: T2, ownerId: 'u2' }),
          boardToken({ id: FOE, side: 'foe', ownerId: null }),
          boardToken({ id: 'a0000000-0000-4000-8000-000000000009', ownerId: 'u1', copyOf: T1 }),
        ],
      },
      { ...openMap(8, 8), zones },
    ),
  );
  store.setRole('gm', 'gm');
  store.setRole('u1', 'player');
  const traps = createFakeTraps(read);
  const handle = createSecretActHandler({
    store,
    roles: store,
    states: traps.states,
    finish: createTrapFinisher(traps.deps),
  });
  const ask = (zoneId: string, action: string, who = 'gm', boardId = BOARD) =>
    handle(who, { boardId, zoneId, action });
  return { store, traps, ask };
}

describe('what the game master does to a zone', () => {
  test('rearms and disarms a trap, as it was asked', async () => {
    const { traps, ask } = setup();
    expect(await ask('losa', 'rearm')).toStrictEqual({ ok: true });
    expect(await ask('losa', 'disarm')).toStrictEqual({ ok: true });
    expect(traps.fake.acts).toStrictEqual([
      { boardId: BOARD, zoneId: 'losa', what: 'rearm', dc: 0, tokenIds: [] },
      { boardId: BOARD, zoneId: 'losa', what: 'disarm', dc: 0, tokenIds: [] },
    ]);
  });

  test('marks a zone as found by the tokens of the party, with its difficulty', async () => {
    const { traps, ask } = setup();
    expect(await ask('losa', 'found')).toStrictEqual({ ok: true });
    expect(traps.fake.acts).toStrictEqual([
      { boardId: BOARD, zoneId: 'losa', what: 'found', dc: 12, tokenIds: [T1, T2] },
    ]);
  });

  test('finishes the effect that a trap was left waiting for, once', async () => {
    const { traps, ask } = setup({
      states: [
        {
          zoneId: 'losa',
          armed: false,
          timesSprung: 1,
          pendingTokenId: T1,
          pendingKey: 'k-1',
        },
      ],
      stepped: [],
    });
    expect(await ask('losa', 'finish')).toStrictEqual({ ok: true });
    expect(traps.fake.effects).toHaveLength(1);
    expect(traps.fake.settles).toStrictEqual([{ boardId: BOARD, zoneId: 'losa', key: 'k-1' }]);
  });

  test('says there is nothing to finish when the trap waits for nothing', async () => {
    const { traps, ask } = setup({
      states: [
        { zoneId: 'losa', armed: false, timesSprung: 1, pendingTokenId: null, pendingKey: null },
        { zoneId: 'otra', armed: false, timesSprung: 1, pendingTokenId: T1, pendingKey: 'k-2' },
      ],
      stepped: [],
    });
    expect(await ask('losa', 'finish')).toStrictEqual({ ok: false, error: 'invalid_request' });
    expect(await ask('vieja', 'finish')).toStrictEqual({ ok: false, error: 'invalid_request' });
    expect(traps.fake.effects).toStrictEqual([]);
  });

  test('refuses a trap that says nothing of what it does, and a zone with no difficulty to find', async () => {
    const { traps, ask } = setup();
    expect(await ask('vieja', 'rearm')).toStrictEqual({ ok: false, error: 'invalid_request' });
    expect(await ask('sin-cd', 'found')).toStrictEqual({ ok: false, error: 'invalid_request' });
    expect(await ask('sin-cd', 'disarm')).toStrictEqual({ ok: false, error: 'invalid_request' });
    expect(traps.fake.acts).toStrictEqual([]);
  });

  test('knows no zone that is not there, and no area', async () => {
    const { ask } = setup();
    expect(await ask('nada', 'rearm')).toStrictEqual({ ok: false, error: 'zone_not_found' });
    expect(await ask('sala', 'found')).toStrictEqual({ ok: false, error: 'zone_not_found' });
  });

  test('is for the game master of the campaign, and nobody else is told the board is there', async () => {
    const { traps, ask } = setup();
    expect(await ask('losa', 'rearm', 'u1')).toStrictEqual({ ok: false, error: 'forbidden' });
    expect(await ask('losa', 'rearm', 'stranger')).toStrictEqual({
      ok: false,
      error: 'board_not_found',
    });
    expect(await ask('losa', 'rearm', 'gm', 'b0000000-0000-4000-8000-0000000000ff')).toStrictEqual({
      ok: false,
      error: 'board_not_found',
    });
    expect(traps.fake.acts).toStrictEqual([]);
  });

  test('says the board is not there when the database says it is not', async () => {
    const { traps, ask } = setup();
    traps.fake.boardThere = false;
    expect(await ask('losa', 'found')).toStrictEqual({ ok: false, error: 'board_not_found' });
    expect(await ask('losa', 'rearm')).toStrictEqual({ ok: false, error: 'board_not_found' });
  });

  test('refuses a request that is not well made', async () => {
    const { store, traps } = setup();
    const handle = createSecretActHandler({
      store,
      roles: store,
      states: traps.states,
      finish: createTrapFinisher(traps.deps),
    });
    for (const body of [
      null,
      {},
      { boardId: BOARD, zoneId: 'losa', action: 'dance' },
      { boardId: 'x', zoneId: 'losa', action: 'rearm' },
      { boardId: BOARD, zoneId: '', action: 'rearm' },
      { boardId: BOARD, zoneId: 'a'.repeat(65), action: 'rearm' },
      { boardId: BOARD, zoneId: 1, action: 'rearm' },
    ]) {
      expect(await handle('gm', body)).toStrictEqual({ ok: false, error: 'invalid_request' });
    }
  });
});
